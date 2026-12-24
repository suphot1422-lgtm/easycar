"use client"

import React, { useEffect, useState } from "react"
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileText,
  Printer,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import {
  AS400LiveSearchInput,
  AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import { cn } from "@/lib/utils"
import { fmtThaiMoney, getTodayDmy, RED_API_BASE } from "../_shared/redUtils"
import { BankLookupModal } from "../_shared/RedPlateLookupModals"
import { ERR_INPUT_CLS, PrintAdvanceData } from "./types"

interface Props {
  open: boolean
  yar: number
  data: PrintAdvanceData | null
  onClose: () => void
  onUpdated: (nextData: PrintAdvanceData) => void
}

type InvalidChequeField = "cheque_date" | "pay_in_type" | "bank_code" | "cheque_no" | null

function printHtmlElement(
  elementId: string,
  title: string,
  orientation: "landscape" | "portrait"
): void {
  if (typeof window === "undefined") return
  const element = document.getElementById(elementId)
  if (!element) return

  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = orientation === "landscape" ? "1123px" : "794px"
  iframe.style.height = orientation === "landscape" ? "794px" : "1123px"
  iframe.style.border = "0"
  iframe.style.opacity = "0"
  iframe.style.pointerEvents = "none"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) return

  const styles = Array.from(document.querySelectorAll("link[rel='stylesheet'], style"))
    .map((el) => el.outerHTML)
    .join("\n")

  doc.open()
  doc.write(`
    <!DOCTYPE html>
    <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        ${styles}
        <style>
          @page { size: A4 ${orientation}; margin: 10mm; }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box;
          }
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            font-family: 'Sarabun', 'Inter', -apple-system, sans-serif !important;
          }
          #printable-area { width: 100% !important; margin: 0 !important; padding: 0 !important; }
          table { width: 100% !important; border-collapse: collapse !important; }
        </style>
      </head>
      <body>
        <div id="printable-area">${element.innerHTML}</div>
      </body>
    </html>
  `)
  doc.close()

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 1500)
    }
  }, 400)
}

function ApprovalListingBody({ data }: { data: PrintAdvanceData }) {
  return (
    <div className="bg-white text-black p-6 border border-slate-300 shadow-sm space-y-3 text-[11px] leading-snug">
      <div className="flex justify-between items-start border-b-2 border-slate-900 pb-2.5">
        <div>
          <div className="text-sm font-bold">{data.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
          <div className="text-xs text-slate-700">
            สาขา {data.branch_code} {data.branch_name}
          </div>
          <div className="text-sm font-bold mt-1">
            รายงานขออนุมัติเบิกเงินทดรองจ่ายเงินมัดจำป้ายแดง
          </div>
        </div>
        <div className="text-right font-mono space-y-0.5 text-[11px]">
          <div className="font-bold text-xs">
            เลขที่ใบสำคัญจ่าย: {data.voucher_no_display || data.doc_no_fmt}
          </div>
          <div>วันที่เบิก: {data.doc_date}</div>
          <div className="text-slate-600">
            พิมพ์วันที่: {data.print_date} {data.print_time}
          </div>
        </div>
      </div>

      <table className="w-full border border-slate-400 text-[10.5px]">
        <thead className="bg-slate-100">
          <tr>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center w-9">ลำดับ</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขที่รับมัดจำ</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center">วันที่รับ</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-left">รุ่นรถ</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขใบจอง</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขเครื่อง</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขตัวถัง</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-left">ชื่อลูกค้า</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขใบกำกับภาษี</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center">วันที่ใบกำกับ</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center">ป้ายแดง</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-right">จำนวนเงิน</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((it, idx) => (
            <tr key={idx}>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.seq || idx + 1}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.adv_rec_no || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.adv_rec_date || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1">{it.product_name || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.cust_order || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.engine_no || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.chassis_no || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1">{it.customer_name || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.tax_inv_no || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.tax_inv_date || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono font-bold">{it.red_plate || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                {fmtThaiMoney(it.amount)}
              </td>
            </tr>
          ))}
          <tr className="bg-slate-100 font-bold">
            <td colSpan={11} className="border border-slate-400 px-2 py-1.5">
              <div className="flex justify-between items-center">
                <span>({data.thai_baht_text})</span>
                <span>รวมเงินเบิกทดรองจ่ายทั้งสิ้น ({data.items.length} คัน)</span>
              </div>
            </td>
            <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono text-xs">
              {fmtThaiMoney(data.total_amount)}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="grid grid-cols-3 gap-10 pt-8 text-center text-xs">
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-4" />
          <div className="mt-1.5 font-semibold">ผู้ขอเบิก / ผู้จัดทำ</div>
          <div className="text-[10px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-4" />
          <div className="mt-1.5 font-semibold">ผู้ตรวจสอบ / หัวหน้าสำนักงาน</div>
          <div className="text-[10px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-4" />
          <div className="mt-1.5 font-semibold">ผู้อนุมัติ</div>
          <div className="text-[10px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
      </div>
    </div>
  )
}

function ChequePrintBody({ data }: { data: PrintAdvanceData }) {
  const chq = data.cheque
  if (!chq || !chq.has_cheque) {
    return (
      <div className="bg-white border border-slate-300 rounded-lg p-10 text-center text-xs text-slate-500">
        ยังไม่ได้ระบุข้อมูลเช็คสั่งจ่ายสำหรับใบเบิกนี้ กรุณากรอกข้อมูลออกเช็คด้านบนแล้วกดบันทึกเพื่อแสดงแบบฟอร์มเช็ค
      </div>
    )
  }

  const payeeDisplay =
    chq.payee_name || (chq.raw_payee_name ? `${chq.raw_payee_name}////` : "////")
  const amtMasked = chq.amount_masked || `${fmtThaiMoney(chq.amount)}**`

  return (
    <div className="space-y-4">
      <div className="bg-white text-black p-8 border-2 border-slate-400 shadow-sm max-w-[740px] mx-auto relative">
        <div className="flex justify-between items-start mb-8">
          <div className="text-[11px] font-mono leading-tight text-slate-900">
            <div>--------------</div>
            <div className="font-bold tracking-wider">A/C PAYEE ONLY</div>
            <div>--------------</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500 mb-0.5">วันที่สั่งจ่าย</div>
            <div className="text-sm font-bold tracking-wide">{chq.thai_cheque_date || chq.cheque_date}</div>
          </div>
        </div>

        <div className="space-y-5 text-sm">
          <div className="flex items-baseline gap-3 border-b border-dotted border-slate-400 pb-1.5">
            <span className="text-xs text-slate-500 w-24 shrink-0">จ่ายให้แก่</span>
            <span className="font-bold text-base text-slate-900">{payeeDisplay}</span>
          </div>

          <div className="flex items-baseline justify-between gap-4">
            <div className="flex items-baseline gap-3 flex-1 border-b border-dotted border-slate-400 pb-1.5">
              <span className="text-xs text-slate-500 w-24 shrink-0">จำนวนเงิน</span>
              <span className="font-semibold text-slate-900">{chq.thai_baht_text}</span>
            </div>
            <div className="border-2 border-slate-700 px-4 py-1.5 font-mono font-bold text-base bg-slate-50 min-w-[170px] text-right">
              {amtMasked}
            </div>
          </div>
        </div>

        <div className="mt-10 pt-4 border-t border-dashed border-slate-300 flex justify-between text-[11px] text-slate-500 font-mono">
          <span>
            ธนาคาร: {chq.bank_code} {chq.bank_name ? `(${chq.bank_name})` : ""} · ประเภท:{" "}
            {chq.pay_in_type === "U" ? "เช็คต่างจังหวัด" : "เช็คในเขต"}
          </span>
          <span>เลขที่เช็ค: {chq.cheque_no || "-"} · ใบเบิก: {data.doc_no_fmt}</span>
        </div>
      </div>
    </div>
  )
}

export function Rpm220PrintModal({ open, yar, data, onClose, onUpdated }: Props) {
  const [activeTab, setActiveTab] = useState<"listing" | "cheque">("listing")
  const [showChequeForm, setShowChequeForm] = useState(false)
  const [chequeDate, setChequeDate] = useState("")
  const [payInType, setPayInType] = useState<"L" | "U">("L")
  const [bankCode, setBankCode] = useState("")
  const [bankName, setBankName] = useState("")
  const [chequeNo, setChequeNo] = useState("")
  const [savingCheque, setSavingCheque] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<InvalidChequeField>(null)
  const [openBankModal, setOpenBankModal] = useState(false)

  useEffect(() => {
    if (!open || !data) return
    setActiveTab("listing")
    setFormError(null)
    setFormSuccess(null)
    setInvalidField(null)
    if (data.cheque && data.cheque.has_cheque) {
      setChequeDate(data.cheque.cheque_date || getTodayDmy())
      setPayInType(data.cheque.pay_in_type === "U" ? "U" : "L")
      setBankCode(data.cheque.bank_code || "")
      setBankName(data.cheque.bank_name || "")
      setChequeNo(data.cheque.cheque_no || "")
      setShowChequeForm(false)
    } else {
      setChequeDate(getTodayDmy())
      setPayInType("L")
      setBankCode("")
      setBankName("")
      setChequeNo("")
      setShowChequeForm(false)
    }
  }, [open, data])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (openBankModal) return
      if (e.key === "Escape" || e.key === "F12") {
        e.preventDefault()
        onClose()
      } else if (e.key === "F2" && showChequeForm && data?.cheque?.is_editable !== false) {
        e.preventDefault()
        setOpenBankModal(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, openBankModal, showChequeForm, data, onClose])

  if (!open || !data) return null

  const chequeLocked = Boolean(data.cheque?.has_cheque && !data.cheque.is_editable)
  const elementId =
    activeTab === "listing"
      ? `rpm220-print-listing-${data.doc_no}`
      : `rpm220-print-cheque-${data.doc_no}`
  const printTitle =
    activeTab === "listing"
      ? `รายงานขออนุมัติเบิกเงินทดรอง-${data.doc_no_fmt}`
      : `เช็คสั่งจ่าย-${data.doc_no_fmt}`

  const clearErr = () => {
    setFormError(null)
    setFormSuccess(null)
    setInvalidField(null)
  }

  const handleSaveCheque = async () => {
    clearErr()
    if (!chequeDate.trim() || !parseAS400Date(chequeDate)) {
      setInvalidField("cheque_date")
      setFormError("กรุณาระบุวันที่เช็คให้ถูกต้อง (วว/ดด/ปป)")
      return
    }
    if (payInType !== "L" && payInType !== "U") {
      setInvalidField("pay_in_type")
      setFormError("กรุณาเลือกประเภทเช็ค (ในเขต / ต่างจังหวัด)")
      return
    }
    if (!bankCode.trim()) {
      setInvalidField("bank_code")
      setFormError("กรุณาระบุรหัสธนาคารสำหรับออกเช็ค")
      return
    }

    setSavingCheque(true)
    try {
      const res = await fetch(
        `${RED_API_BASE}/rpm220c/advances/${yar}/${data.company_code}/${data.branch_code}/${data.doc_no}/print`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cheque_date: chequeDate.trim(),
            pay_in_type: payInType,
            bank_code: bankCode.trim().toUpperCase(),
            cheque_no: chequeNo.trim(),
          }),
        }
      )
      const resData = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(resData.detail || "ไม่สามารถบันทึกข้อมูลเช็คสั่งจ่ายได้")
        return
      }
      onUpdated(resData as PrintAdvanceData)
      setFormSuccess("บันทึกข้อมูลเช็คสั่งจ่ายเรียบร้อยแล้ว พร้อมพิมพ์เช็ค")
      setShowChequeForm(false)
      setActiveTab("cheque")
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSavingCheque(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
          <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="text-sm font-bold">
                พิมพ์เอกสารและออกเช็ค — ใบเบิกเลขที่ {data.doc_no_fmt}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700"
                onClick={() => setShowChequeForm((v) => !v)}
              >
                <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                {data.cheque?.has_cheque ? "แก้ไข / ดูข้อมูลเช็ค" : "ออกเช็คสั่งจ่าย"}
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={activeTab === "cheque" && !data.cheque?.has_cheque}
                onClick={() =>
                  printHtmlElement(
                    elementId,
                    printTitle,
                    activeTab === "listing" ? "landscape" : "portrait"
                  )
                }
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                {activeTab === "listing" ? "สั่งพิมพ์ใบขออนุมัติ (แนวนอน A4)" : "สั่งพิมพ์เช็คสั่งจ่าย"}
              </Button>
            </div>
          </div>

          <div className="px-5 py-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("listing")}
                className={cn(
                  "px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 border transition-colors",
                  activeTab === "listing"
                    ? "bg-rose-700 text-white border-rose-700"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                )}
              >
                <FileText className="w-3.5 h-3.5" />
                1. รายงานขออนุมัติเบิกทดรอง (12 คอลัมน์)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("cheque")}
                className={cn(
                  "px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 border transition-colors",
                  activeTab === "cheque"
                    ? "bg-rose-700 text-white border-rose-700"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                )}
              >
                <CreditCard className="w-3.5 h-3.5" />
                2. แบบฟอร์มเช็คสั่งจ่าย {data.cheque?.has_cheque ? `(${data.cheque.cheque_no})` : "(ยังไม่ออกเช็ค)"}
              </button>
            </div>
            <div className="text-[11px] text-slate-500">
              ยอดรวมจ่าย: <strong className="font-mono text-rose-700">{fmtThaiMoney(data.total_amount)} บาท</strong>
            </div>
          </div>

          {formSuccess && (
            <div className="mx-5 mt-3 rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}

          {showChequeForm && (
            <div className="mx-5 mt-3 rounded-lg border border-slate-300 bg-slate-50 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-rose-700" />
                  <span>ข้อมูลเช็คสั่งจ่ายเงินทดรองป้ายแดง (ไม่บังคับ)</span>
                </div>
                {chequeLocked && (
                  <span className="text-[11px] font-semibold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
                    เช็คถูกตัดบัญชีแล้ว ไม่สามารถแก้ไขได้
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    วันที่เช็ค *:
                  </label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      disabled={chequeLocked}
                      value={chequeDate}
                      onChange={(v) => {
                        setChequeDate(v)
                        clearErr()
                      }}
                      inputClassName={cn(
                        "h-7",
                        invalidField === "cheque_date" ? ERR_INPUT_CLS : "border-slate-300"
                      )}
                    />
                  </div>
                </div>

                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    ประเภทเช็ค *:
                  </label>
                  <select
                    disabled={chequeLocked}
                    value={payInType}
                    onChange={(e) => {
                      setPayInType(e.target.value as "L" | "U")
                      clearErr()
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 px-2 rounded border bg-white text-xs text-slate-900 disabled:bg-slate-100",
                      invalidField === "pay_in_type" ? ERR_INPUT_CLS : "border-slate-300"
                    )}
                  >
                    <option value="L">เช็คในเขต</option>
                    <option value="U">เช็คต่างจังหวัด</option>
                  </select>
                </div>

                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    ธนาคาร *:
                  </label>
                  <div className="flex-1 min-w-0 flex items-center gap-1.5">
                    <div className="flex-1 min-w-0">
                      <AS400LiveSearchInput
                        value={bankCode}
                        displayValue={bankName ? `${bankCode} — ${bankName}` : bankCode}
                        disabled={chequeLocked}
                        maxLength={3}
                        uppercase
                        placeholder="รหัสธนาคาร"
                        inputClassName={cn(
                          "h-7 font-mono text-xs",
                          invalidField === "bank_code" ? ERR_INPUT_CLS : "border-slate-300"
                        )}
                        onChange={(val) => {
                          setBankCode(val.toUpperCase())
                          setBankName("")
                          clearErr()
                        }}
                        onSelect={(opt: AS400LiveSearchOption) => {
                          setBankCode(opt.code)
                          setBankName(opt.label)
                          clearErr()
                        }}
                        onOpenLookup={() => setOpenBankModal(true)}
                        fetchOptions={async (q) => {
                          const res = await fetch(
                            `${RED_API_BASE}/lookup/banks?search=${encodeURIComponent(q)}&limit=12`
                          )
                          if (!res.ok) return []
                          const d = await res.json()
                          return (d.items || []).map((b: { code: string; name?: string }) => ({
                            key: b.code,
                            code: b.code,
                            label: b.name || b.code,
                            raw: b,
                          }))
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    เลขที่เช็ค:
                  </label>
                  <Input
                    disabled={chequeLocked}
                    maxLength={8}
                    value={chequeNo}
                    onChange={(e) => {
                      setChequeNo(e.target.value)
                      clearErr()
                    }}
                    placeholder="ไม่บังคับ"
                    className={cn(
                      "h-7 flex-1 min-w-0 font-mono font-semibold text-xs disabled:bg-slate-100",
                      invalidField === "cheque_no" ? ERR_INPUT_CLS : "border-slate-300"
                    )}
                  />
                </div>
              </div>

              {formError && (
                <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {!chequeLocked && (
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowChequeForm(false)}
                    className="h-7 text-xs bg-white"
                  >
                    ยกเลิก
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingCheque}
                    onClick={handleSaveCheque}
                    className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    {savingCheque ? "กำลังบันทึกเช็ค..." : "บันทึกข้อมูลเช็คและแสดงเช็ค"}
                  </Button>
                </div>
              )}
            </div>
          )}

          <div className="p-5 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex-1">
            <div id={elementId} className={activeTab === "listing" ? "max-w-[1060px] mx-auto" : "max-w-[760px] mx-auto"}>
              {activeTab === "listing" ? (
                <ApprovalListingBody data={data} />
              ) : (
                <ChequePrintBody data={data} />
              )}
            </div>
          </div>

          <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex justify-end">
            <Button type="button" size="sm" variant="outline" onClick={onClose} className="h-7 text-xs">
              ปิดหน้าต่าง (F12)
            </Button>
          </div>
        </div>
      </div>

      <BankLookupModal
        open={openBankModal}
        onOpenChange={setOpenBankModal}
        onSelect={(b) => {
          setBankCode(b.code)
          setBankName(b.name)
          clearErr()
        }}
      />
    </>
  )
}
