"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Search, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import { dmyToApiYymmdd, parseMoneyInput, RED_API_BASE } from "../_shared/redUtils"
import { BankLookupModal, OrderCustomerLookupModal } from "../_shared/RedPlateLookupModals"
import {
  ERR_INPUT_CLS,
  HeaderDraftState,
  OrderLookupResult,
  PAYMENT_METHODS,
  Rpm210LookupOptions,
} from "./types"

type InvalidField =
  | "company"
  | "branch"
  | "period"
  | "receipt_date"
  | "order_no"
  | "payment_method"
  | "amount"
  | "bank_code"
  | "pay_in_type"
  | "cheque_no"
  | "cheque_date"
  | null

interface Props {
  isEdit: boolean
  options: Rpm210LookupOptions
  draft: HeaderDraftState
  onChange: (updater: (prev: HeaderDraftState) => HeaderDraftState) => void
  onCancel: () => void
  onNext: () => void
}

export function Rpm210HeaderCard({ isEdit, options, draft, onChange, onCancel, onNext }: Props) {
  const [formError, setFormError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<InvalidField>(null)
  const [lockDateStr, setLockDateStr] = useState("")
  const [lockDateYmd, setLockDateYmd] = useState(0)
  const [loadingOrder, setLoadingOrder] = useState(false)
  const [orderNotice, setOrderNotice] = useState<string | null>(null)
  const [openOrderModal, setOpenOrderModal] = useState(false)
  const [openBankModal, setOpenBankModal] = useState(false)

  const clearErr = useCallback(() => {
    setFormError(null)
    setInvalidField(null)
  }, [])

  const branchChoices = useMemo(() => {
    const matched = options.branches.filter((b) => b.company_code === draft.company_code)
    return matched.length > 0 ? matched : options.branches.filter((b) => b.company_code === "99")
  }, [options.branches, draft.company_code])

  useEffect(() => {
    const mm = parseInt(draft.period_mm, 10)
    const yy = parseInt(draft.period_yy, 10)
    if (!draft.company_code || !draft.branch_code || !mm || mm < 1 || mm > 12 || !yy) return
    const qs = new URLSearchParams({
      company_code: draft.company_code,
      branch_code: draft.branch_code,
      period_mm: String(mm),
      period_yy: String(yy),
    })
    fetch(`${RED_API_BASE}/rpm210c/next-doc?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setLockDateStr(d.lock_date || "")
        setLockDateYmd(Number(d.lock_date_ymd || 0))
        if (!isEdit && d.doc_no) {
          onChange((prev) => ({
            ...prev,
            doc_no: Number(d.doc_no),
            doc_no_fmt: d.doc_no_fmt || String(d.doc_no).padStart(6, "0"),
          }))
        }
      })
      .catch(() => {})
  }, [isEdit, draft.company_code, draft.branch_code, draft.period_mm, draft.period_yy, onChange])

  const fetchOrderDetail = useCallback(
    async (ordYear: string, ordNo: string) => {
      const y = parseInt(ordYear, 10)
      const n = parseInt(ordNo, 10)
      if (!y || !n) return
      setLoadingOrder(true)
      setOrderNotice(null)
      clearErr()
      try {
        const qs = new URLSearchParams({
          company_code: draft.company_code,
          branch_code: draft.branch_code,
          order_year: String(y),
          order_no: String(n),
        })
        if (isEdit && draft.doc_no) qs.set("exclude_doc_no", String(draft.doc_no))
        const res = await fetch(`${RED_API_BASE}/rpm210c/order-lookup?${qs.toString()}`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setInvalidField("order_no")
          setFormError(data.detail || "ไม่พบเลขที่ใบคำขอซื้อรถยนต์ในระบบ")
          return
        }
        const o = data as OrderLookupResult
        if (o.has_existing_deposit) {
          setInvalidField("order_no")
          setFormError(
            `ใบคำขอนี้มีใบรับเงินมัดจำป้ายแดงที่ใช้งานอยู่แล้ว (เลขที่ ${String(o.existing_doc_no || "").padStart(6, "0")})`
          )
        } else {
          setOrderNotice(`ดึงข้อมูลใบคำขอ ${o.order_no_fmt || n} สำเร็จ`)
        }
        onChange((prev) => ({
          ...prev,
          order_year: String(o.order_year || y),
          order_no: String(o.order_no || n),
          order_date: o.order_date || "",
          customer_code: o.customer_code || "",
          customer_name: o.customer_name || "",
          customer_short_name: o.customer_short_name || "",
          customer_address: o.customer_address || "",
          customer_phone: o.customer_phone || "",
          customer_tax_id: o.customer_tax_id || "",
          salesman_code: String(o.salesman_code || ""),
          salesman_name: o.salesman_name || "",
          chassis_no: o.chassis_no || "",
          engine_no: o.engine_no || "",
          product_name: o.product_name || "",
          brand_name: o.brand_name || "",
          color_name: o.color_name || "",
          remark: prev.remark.trim() ? prev.remark : o.default_remark || "",
        }))
      } catch {
        setInvalidField("order_no")
        setFormError("ไม่สามารถเชื่อมต่อเพื่อดึงข้อมูลใบคำขอได้")
      } finally {
        setLoadingOrder(false)
      }
    },
    [draft.company_code, draft.branch_code, draft.doc_no, isEdit, onChange, clearErr]
  )

  useEffect(() => {
    if (openOrderModal || openBankModal) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault()
        setOpenBankModal(true)
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onCancel()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [openOrderModal, openBankModal, onCancel])

  const handleValidateAndNext = () => {
    clearErr()
    const mm = parseInt(draft.period_mm, 10)
    const yy = parseInt(draft.period_yy, 10)
    if (!draft.company_code) {
      setInvalidField("company")
      return setFormError("กรุณาเลือกรหัสบริษัท")
    }
    if (!draft.branch_code) {
      setInvalidField("branch")
      return setFormError("กรุณาเลือกรหัสสาขา")
    }
    if (!mm || mm < 1 || mm > 12 || !yy || yy > 41) {
      setInvalidField("period")
      return setFormError("กรุณาระบุงวดบัญชี (เดือน/ปี 2 หลัก) ให้ถูกต้อง")
    }
    const parsedDt = parseAS400Date(draft.receipt_date)
    if (!parsedDt) {
      setInvalidField("receipt_date")
      return setFormError("กรุณาระบุวันที่รับเงินให้ถูกต้อง (วว/ดด/ปป)")
    }
    if (parsedDt.month !== mm || parseInt(parsedDt.yy, 10) !== yy) {
      setInvalidField("receipt_date")
      return setFormError("วันที่รับเงินต้องตรงกับงวดบัญชีที่ระบุ")
    }
    const ymdNum = parseInt(dmyToApiYymmdd(draft.receipt_date) || "0", 10)
    if (lockDateYmd > 0 && ymdNum <= lockDateYmd) {
      setInvalidField("receipt_date")
      return setFormError(`วันที่รับเงินอยู่ในช่วงที่ปิดงวดบัญชีแล้ว (ปิดงวดถึง ${lockDateStr})`)
    }
    if (!draft.order_year.trim() || !draft.order_no.trim() || !draft.customer_code.trim()) {
      setInvalidField("order_no")
      return setFormError("กรุณาระบุและดึงข้อมูลเลขที่ใบคำขอซื้อรถยนต์ให้เรียบร้อย")
    }
    const amt = parseMoneyInput(draft.amount_str)
    if (amt <= 0) {
      setInvalidField("amount")
      return setFormError("กรุณาระบุจำนวนเงินรับมัดจำมากกว่า 0.00 บาท")
    }
    const bk = draft.bank_code.trim().toUpperCase()
    if (!bk) {
      setInvalidField("bank_code")
      return setFormError("กรุณาระบุรหัสธนาคาร / บัญชีเงินสด (กด F2 เพื่อค้นหา)")
    }
    if (draft.company_code === "99" && bk === "SCS") {
      setInvalidField("bank_code")
      return setFormError("ไม่อนุญาตให้ใช้รหัสธนาคารนี้สำหรับบริษัทที่เลือก")
    }
    if (options.banks.length > 0 && !options.banks.some((b) => b.code.toUpperCase() === bk)) {
      setInvalidField("bank_code")
      return setFormError("ไม่พบรหัสธนาคารในฐานข้อมูล กรุณากดค้นหา (F2)")
    }
    if (draft.payment_method === "2" || draft.payment_method === "3") {
      if (draft.pay_in_type !== "L" && draft.pay_in_type !== "U") {
        setInvalidField("pay_in_type")
        return setFormError("กรุณาเลือกประเภทเช็ค/โอน (ในเขต หรือ ต่างจังหวัด)")
      }
      if (!draft.cheque_no.trim()) {
        setInvalidField("cheque_no")
        return setFormError("กรุณาระบุเลขที่เช็ค หรือเลขอ้างอิงการโอน")
      }
      if (!parseAS400Date(draft.cheque_date)) {
        setInvalidField("cheque_date")
        return setFormError("กรุณาระบุวันที่ครบกำหนดให้ถูกต้อง (วว/ดด/ปป)")
      }
    }
    if (!draft.remark.trim() && draft.customer_short_name) {
      onChange((prev) => ({
        ...prev,
        remark: `รับเงินมัดจำป้ายแดง ${prev.customer_short_name}`.slice(0, 50),
      }))
    }
    onNext()
  }

  const isTransferOrCheque = draft.payment_method === "2" || draft.payment_method === "3"

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-rose-400" />
            <h2 className="text-sm font-bold">
              ขั้นตอนที่ 1: {isEdit ? "แก้ไขข้อมูลหัวใบรับเงินมัดจำป้ายแดง" : "บันทึกข้อมูลหัวใบรับเงินมัดจำป้ายแดง"}
            </h2>
          </div>
          <span className="text-xs text-slate-300 font-mono">
            เลขที่ใบรับเงิน: {draft.doc_no_fmt || "รอกำหนดเลขที่"}
          </span>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            <div className="md:col-span-3">
              <Label className="text-xs font-semibold text-slate-700">บริษัท *</Label>
              <select
                disabled={isEdit}
                value={draft.company_code}
                onChange={(e) => {
                  const cmp = e.target.value
                  const matched = options.branches.filter((b) => b.company_code === cmp)
                  const nextBrn = matched.length > 0 ? matched[0].code : "00"
                  onChange((prev) => ({ ...prev, company_code: cmp, branch_code: nextBrn }))
                  clearErr()
                }}
                className={cn(
                  "mt-1 h-8 w-full px-2 rounded border bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-600",
                  invalidField === "company" ? ERR_INPUT_CLS : "border-slate-300"
                )}
              >
                {options.companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <Label className="text-xs font-semibold text-slate-700">สาขา *</Label>
              <select
                disabled={isEdit}
                value={draft.branch_code}
                onChange={(e) => {
                  onChange((prev) => ({ ...prev, branch_code: e.target.value }))
                  clearErr()
                }}
                className={cn(
                  "mt-1 h-8 w-full px-2 rounded border bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-600",
                  invalidField === "branch" ? ERR_INPUT_CLS : "border-slate-300"
                )}
              >
                {branchChoices.map((b) => (
                  <option key={`${b.company_code}-${b.code}`} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <Label className="text-xs font-semibold text-slate-700">งวดบัญชี (ดด/ปป) *</Label>
              <div className="mt-1 flex items-center gap-1">
                <Input
                  disabled={isEdit}
                  maxLength={2}
                  value={draft.period_mm}
                  onChange={(e) => {
                    onChange((prev) => ({ ...prev, period_mm: e.target.value.replace(/\D/g, "") }))
                    clearErr()
                  }}
                  placeholder="ดด"
                  className={cn(
                    "h-8 text-center font-mono disabled:bg-slate-100",
                    invalidField === "period" ? ERR_INPUT_CLS : "border-slate-300"
                  )}
                />
                <span className="text-slate-400 font-bold">/</span>
                <Input
                  disabled={isEdit}
                  maxLength={2}
                  value={draft.period_yy}
                  onChange={(e) => {
                    onChange((prev) => ({ ...prev, period_yy: e.target.value.replace(/\D/g, "") }))
                    clearErr()
                  }}
                  placeholder="ปป"
                  className={cn(
                    "h-8 text-center font-mono disabled:bg-slate-100",
                    invalidField === "period" ? ERR_INPUT_CLS : "border-slate-300"
                  )}
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <Label className="text-xs font-semibold text-slate-700">เลขที่ใบรับเงิน</Label>
              <Input
                readOnly
                value={draft.doc_no_fmt || "-"}
                className="mt-1 h-8 font-mono font-bold text-center bg-slate-100 border-slate-200 text-rose-700"
              />
            </div>

            <div className="md:col-span-2">
              <Label className="text-xs font-semibold text-slate-700">วันที่รับเงิน (วว/ดด/ปป) *</Label>
              <div className="mt-1">
                <AS400DatePicker
                  value={draft.receipt_date}
                  onChange={(val) => {
                    onChange((prev) => ({ ...prev, receipt_date: val }))
                    clearErr()
                  }}
                  inputClassName={cn(
                    "h-8",
                    invalidField === "receipt_date" ? ERR_INPUT_CLS : "border-slate-300"
                  )}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <Label className="text-xs font-semibold text-slate-700">อ้างอิงเลขที่ใบคำขอซื้อรถยนต์ (ปี / เลขที่ใบคำขอ) *</Label>
              <div className="mt-1 flex items-center gap-1.5">
                <Input
                  maxLength={2}
                  value={draft.order_year}
                  onChange={(e) => {
                    onChange((prev) => ({ ...prev, order_year: e.target.value.replace(/\D/g, "") }))
                    clearErr()
                  }}
                  placeholder="ปี"
                  className={cn(
                    "h-8 w-14 text-center font-mono",
                    invalidField === "order_no" ? ERR_INPUT_CLS : "border-slate-300"
                  )}
                />
                <span className="text-slate-400 font-bold">/</span>
                <Input
                  maxLength={6}
                  value={draft.order_no}
                  onChange={(e) => {
                    onChange((prev) => ({ ...prev, order_no: e.target.value.replace(/\D/g, "") }))
                    clearErr()
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      fetchOrderDetail(draft.order_year, draft.order_no)
                    }
                  }}
                  placeholder="เลขที่ใบคำขอ 6 หลัก"
                  className={cn(
                    "h-8 flex-1 font-mono font-semibold",
                    invalidField === "order_no" ? ERR_INPUT_CLS : "border-slate-300"
                  )}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loadingOrder}
                  onClick={() => fetchOrderDetail(draft.order_year, draft.order_no)}
                  className="h-8 px-2.5 text-xs border-slate-300 shrink-0"
                >
                  {loadingOrder ? "กำลังดึง..." : "ดึงข้อมูล"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  onClick={() => setOpenOrderModal(true)}
                >
                  <Search className="w-3.5 h-3.5 mr-1" />
                  ค้นหาใบจอง
                </Button>
              </div>
            </div>

            <div className="md:col-span-7">
              {orderNotice && (
                <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{orderNotice}</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div>
              <span className="text-[11px] text-slate-500 block">รหัสลูกค้า / ชื่อลูกค้า</span>
              <span className="font-semibold text-slate-900">
                {draft.customer_code ? `${draft.customer_code} — ${draft.customer_name}` : "-"}
              </span>
              {draft.customer_tax_id && (
                <span className="block text-[11px] font-mono text-slate-500">
                  เลขผู้เสียภาษี: {draft.customer_tax_id}
                </span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">ที่อยู่ / โทรศัพท์</span>
              <span className="text-slate-700">{draft.customer_address || "-"}</span>
              {draft.customer_phone && (
                <span className="block text-[11px] text-slate-500">โทร. {draft.customer_phone}</span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">รุ่นรถ / สีรถ</span>
              <span className="font-medium text-slate-800">
                {[draft.brand_name, draft.product_name].filter(Boolean).join(" ") || "-"}
              </span>
              {draft.color_name && (
                <span className="block text-[11px] text-slate-500">สี: {draft.color_name}</span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">เลขตัวถัง / เลขเครื่อง / พนักงานขาย</span>
              <span className="font-mono text-slate-800 block">
                {draft.chassis_no || "-"} {draft.engine_no ? `/ ${draft.engine_no}` : ""}
              </span>
              <span className="text-[11px] text-slate-600 block">
                ผู้ขาย: {draft.salesman_name || draft.salesman_code || "-"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <Label className="text-xs font-semibold text-slate-700">
                แบบการจ่าย * {isEdit && <span className="text-[11px] text-amber-700">(ล็อกเมื่อแก้ไข)</span>}
              </Label>
              <select
                disabled={isEdit}
                value={draft.payment_method}
                onChange={(e) => {
                  const pm = e.target.value as "1" | "2" | "3" | "4"
                  onChange((prev) => ({
                    ...prev,
                    payment_method: pm,
                    pay_in_type: pm === "2" || pm === "3" ? prev.pay_in_type || "L" : "",
                    cheque_no: pm === "2" || pm === "3" ? prev.cheque_no : "",
                    cheque_date: pm === "2" || pm === "3" ? prev.cheque_date : "",
                  }))
                  clearErr()
                }}
                className={cn(
                  "mt-1 h-8 w-full px-2 rounded border bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-600",
                  invalidField === "payment_method" ? ERR_INPUT_CLS : "border-slate-300"
                )}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <Label className="text-xs font-semibold text-slate-700">
                จำนวนเงินรับ (บาท) * {isEdit && <span className="text-[11px] text-amber-700">(ล็อกเมื่อแก้ไข)</span>}
              </Label>
              <Input
                disabled={isEdit}
                value={draft.amount_str}
                onChange={(e) => {
                  onChange((prev) => ({ ...prev, amount_str: e.target.value }))
                  clearErr()
                }}
                placeholder="3000.00"
                className={cn(
                  "mt-1 h-8 text-right font-mono font-bold disabled:bg-slate-100 disabled:text-slate-700",
                  invalidField === "amount" ? ERR_INPUT_CLS : "border-slate-300"
                )}
              />
            </div>

            <div className="md:col-span-6">
              <Label className="text-xs font-semibold text-slate-700">รหัสธนาคาร / บัญชีเงินฝาก *</Label>
              <div className="mt-1 flex items-center gap-1.5">
                <Input
                  maxLength={3}
                  value={draft.bank_code}
                  onChange={(e) => {
                    const code = e.target.value.toUpperCase()
                    const found = options.banks.find((b) => b.code.toUpperCase() === code)
                    onChange((prev) => ({ ...prev, bank_code: code, bank_name: found?.name || "" }))
                    clearErr()
                  }}
                  placeholder="เช่น SSR"
                  className={cn(
                    "h-8 w-20 text-center font-mono font-bold",
                    invalidField === "bank_code" ? ERR_INPUT_CLS : "border-slate-300"
                  )}
                />
                <Input
                  readOnly
                  value={draft.bank_name || (draft.bank_code ? "ไม่พบรหัสธนาคาร" : "")}
                  className="h-8 flex-1 bg-slate-100 border-slate-200 text-slate-700"
                />
                <Button
                  type="button"
                  size="sm"
                  className="h-8 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  onClick={() => setOpenBankModal(true)}
                >
                  <Search className="w-3.5 h-3.5 mr-1" />
                  ค้นหา (F2)
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <Label className="text-xs font-semibold text-slate-700">ประเภทเช็ค / โอน</Label>
              <select
                disabled={!isTransferOrCheque}
                value={draft.pay_in_type}
                onChange={(e) => {
                  onChange((prev) => ({ ...prev, pay_in_type: e.target.value as "L" | "U" | "" }))
                  clearErr()
                }}
                className={cn(
                  "mt-1 h-8 w-full px-2 rounded border bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-400",
                  invalidField === "pay_in_type" ? ERR_INPUT_CLS : "border-slate-300"
                )}
              >
                <option value="">-- ไม่ระบุ --</option>
                <option value="L">L — ในเขต (สาขาระยอง/ใกล้เคียง)</option>
                <option value="U">U — ต่างจังหวัด / ต่างเขต</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <Label className="text-xs font-semibold text-slate-700">เลขที่เช็ค / เลขอ้างอิง</Label>
              <Input
                disabled={!isTransferOrCheque}
                maxLength={8}
                value={draft.cheque_no}
                onChange={(e) => {
                  onChange((prev) => ({ ...prev, cheque_no: e.target.value }))
                  clearErr()
                }}
                placeholder={isTransferOrCheque ? "กรอกเลขที่เช็ค/อ้างอิง" : "เฉพาะเงินโอน/เช็ค"}
                className={cn(
                  "mt-1 h-8 font-mono disabled:bg-slate-100",
                  invalidField === "cheque_no" ? ERR_INPUT_CLS : "border-slate-300"
                )}
              />
            </div>

            <div className="md:col-span-2">
              <Label className="text-xs font-semibold text-slate-700">วันที่หน้าเช็ค / ครบกำหนด</Label>
              <div className="mt-1">
                <AS400DatePicker
                  disabled={!isTransferOrCheque}
                  value={draft.cheque_date}
                  onChange={(val) => {
                    onChange((prev) => ({ ...prev, cheque_date: val }))
                    clearErr()
                  }}
                  inputClassName={cn(
                    "h-8",
                    invalidField === "cheque_date" ? ERR_INPUT_CLS : "border-slate-300"
                  )}
                />
              </div>
            </div>

            <div className="md:col-span-4">
              <Label className="text-xs font-semibold text-slate-700">รายละเอียด / หมายเหตุ</Label>
              <Input
                maxLength={50}
                value={draft.remark}
                onChange={(e) => {
                  onChange((prev) => ({ ...prev, remark: e.target.value }))
                  clearErr()
                }}
                placeholder="รับเงินมัดจำป้ายแดง..."
                className="mt-1 h-8 border-slate-300"
              />
            </div>
          </div>

          {formError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" size="sm" variant="outline" onClick={onCancel} className="h-8 text-xs">
            <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
            กลับหน้ารายการ (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleValidateAndNext}
            className="h-8 text-xs bg-rose-700 hover:bg-rose-800 text-white"
          >
            ถัดไป: จัดสรรทะเบียนป้ายแดง
            <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
          </Button>
        </div>
      </div>

      <OrderCustomerLookupModal
        open={openOrderModal}
        onOpenChange={setOpenOrderModal}
        companyCode={draft.company_code}
        branchCode={draft.branch_code}
        onSelect={(item) => {
          const y = String(item.order_year || draft.period_yy || "")
          const n = String(item.order_no || "")
          fetchOrderDetail(y, n)
        }}
      />

      <BankLookupModal
        open={openBankModal}
        onOpenChange={setOpenBankModal}
        onSelect={(item) => {
          onChange((prev) => ({ ...prev, bank_code: item.code, bank_name: item.name || item.eng_name || "" }))
          clearErr()
        }}
      />
    </div>
  )
}
