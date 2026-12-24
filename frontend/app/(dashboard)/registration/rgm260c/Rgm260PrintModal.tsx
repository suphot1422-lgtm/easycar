"use client"

import React, { useEffect, useState } from "react"
import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { printElement } from "@/lib/print-utils"
import { fmtMoney, getTodayDmy, Rgm260ReceiptDetail } from "./types"

interface Props {
  detail: Rgm260ReceiptDetail
  onClose: () => void
  isReprint?: boolean
}

export function Rgm260PrintModal({ detail, onClose, isReprint = false }: Props) {
  const [tab, setTab] = useState<"receipt" | "cancel" | "wht">(
    detail.is_cancelled ? "cancel" : "receipt"
  )

  const handlePrint = () => {
    const id = tab === "receipt" ? "rgm260-print-receipt" : tab === "cancel" ? "rgm260-print-cancel" : "rgm260-print-wht"
    const label = tab === "receipt"
      ? `${detail.print_extras.crm221_doc_title || "ใบรับเงินแทน"}_${detail.doc_prefix}${detail.doc_no_fmt}`
      : tab === "cancel"
        ? `ใบยกเลิกเงินรับแทน_${detail.doc_prefix}${detail.doc_no_fmt}`
        : `หนังสือรับรองหักณที่จ่าย_${detail.doc_no_fmt}`
    printElement(id, label)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F3" || e.key === "F12") {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const nowTime = new Date().toLocaleTimeString("th-TH", { hour12: false })
  const custDisplayName = [detail.customer_name, detail.print_extras.cust_branch_label].filter(Boolean).join(" ")
  const cancelTotal = detail.allocations.reduce((acc, a) => acc + (a.is_cpn ? -a.amount : a.amount), 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-7 text-xs" variant={tab === "receipt" ? "default" : "outline"} onClick={() => setTab("receipt")}>
              ใบรับเงินแทน / ใบเสร็จ
            </Button>
            {detail.is_cancelled && (
              <Button size="sm" className="h-7 text-xs" variant={tab === "cancel" ? "default" : "outline"} onClick={() => setTab("cancel")}>
                ใบยกเลิกเงินรับแทน
              </Button>
            )}
            {detail.wht_certs.length > 0 && (
              <Button size="sm" className="h-7 text-xs" variant={tab === "wht" ? "default" : "outline"} onClick={() => setTab("wht")}>
                หนังสือรับรองหัก ณ ที่จ่าย ({detail.wht_certs.length})
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handlePrint}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> พิมพ์เอกสาร
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onClose}>
              ปิด (F3)
            </Button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1 min-h-0 text-xs text-slate-900 space-y-4">
          {tab === "receipt" && (
            <div id="rgm260-print-receipt" className="border border-slate-300 p-6 space-y-4 rounded bg-white">
              <div className="flex justify-between items-start border-b border-slate-300 pb-3">
                <div className="space-y-0.5">
                  <h2 className="text-base font-bold">{detail.company_name}</h2>
                  <p className="text-slate-600">สาขา {detail.branch_code} — {detail.branch_name}</p>
                  {detail.print_extras.crm221_tax_branch_note && (
                    <p className="text-[11px] font-semibold text-slate-700">{detail.print_extras.crm221_tax_branch_note}</p>
                  )}
                </div>
                <div className="text-right space-y-0.5">
                  {isReprint && <div className="text-[11px] font-bold text-rose-600">* พิมพ์ซ้ำ *</div>}
                  <div className="text-base font-bold">{detail.print_extras.crm221_doc_title || "ใบรับเงินแทน"}</div>
                  <div className="font-mono font-semibold">เลขที่ {detail.doc_prefix}{detail.doc_no_fmt}</div>
                  <div>วันที่รับเงิน {detail.receipt_date} · พิมพ์ {getTodayDmy()} {nowTime}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-b border-slate-200 pb-3">
                <div className="space-y-0.5">
                  <p><span className="text-slate-500">ได้รับเงินจาก: </span><strong>{custDisplayName}</strong> ({detail.customer_code})</p>
                  {detail.print_extras.tax_id && <p><span className="text-slate-500">เลขประจำตัวผู้เสียภาษี: </span><span className="font-mono">{detail.print_extras.tax_id}</span></p>}
                  {(detail.print_extras.addr1 || detail.print_extras.addr2 || detail.print_extras.addr3) && (
                    <p className="text-slate-600">ที่อยู่จัดส่ง: {[detail.print_extras.addr1, detail.print_extras.addr2, detail.print_extras.addr3].filter(Boolean).join(" ")}</p>
                  )}
                  {(detail.print_extras.reg_addr1 || detail.print_extras.reg_addr2) && detail.print_extras.reg_addr1 !== detail.print_extras.addr1 && (
                    <p className="text-slate-600">ที่อยู่ตามทะเบียน: {[detail.print_extras.reg_addr1, detail.print_extras.reg_addr2, detail.print_extras.reg_addr3].filter(Boolean).join(" ")}</p>
                  )}
                  {detail.print_extras.contract_no && <p><span className="text-slate-500">เลขที่สัญญา: </span><span className="font-mono">{detail.print_extras.contract_no}</span></p>}
                </div>
                <div className="text-right space-y-0.5">
                  {detail.print_extras.model_name && <p>รุ่นรถ: {detail.print_extras.model_name}</p>}
                  {detail.print_extras.engine_no && <p>เลขเครื่อง: <span className="font-mono">{detail.print_extras.engine_no}</span></p>}
                  {detail.print_extras.chassis_no && <p>เลขตัวถัง: <span className="font-mono">{detail.print_extras.chassis_no}</span></p>}
                  {detail.print_extras.reg_plate && <p>ทะเบียนรถ: <span className="font-semibold">{detail.print_extras.reg_plate}</span></p>}
                </div>
              </div>

              <table className="w-full border border-slate-300 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 px-3 py-1.5 text-left w-14">ลำดับ</th>
                    <th className="border border-slate-300 px-3 py-1.5 text-left w-16">รหัส</th>
                    <th className="border border-slate-300 px-3 py-1.5 text-left">รายการ</th>
                    <th className="border border-slate-300 px-3 py-1.5 text-right w-36">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.allocations.map((a) => (
                    <React.Fragment key={a.seq}>
                      <tr>
                        <td className="border border-slate-200 px-3 py-1.5">{a.seq}</td>
                        <td className="border border-slate-200 px-3 py-1.5 font-mono">{a.receipt_type}</td>
                        <td className="border border-slate-200 px-3 py-1.5">{a.receipt_type_name}</td>
                        <td className="border border-slate-200 px-3 py-1.5 text-right font-mono font-semibold">
                          {a.show_paren ? `(${fmtMoney(a.net_amount)})` : fmtMoney(a.net_amount)}
                        </td>
                      </tr>
                      {a.has_vat_split && a.vat_amount > 0 && (
                        <tr>
                          <td className="border border-slate-200 px-3 py-1"></td>
                          <td className="border border-slate-200 px-3 py-1"></td>
                          <td className="border border-slate-200 px-3 py-1 text-slate-600 pl-6">ภาษีมูลค่าเพิ่ม 7%</td>
                          <td className="border border-slate-200 px-3 py-1 text-right font-mono">{fmtMoney(a.vat_amount)}</td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={3} className="border border-slate-300 px-3 py-2">
                      รวมเป็นเงินทั้งสิ้น ({detail.thai_baht})
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono">{fmtMoney(detail.crm221_total)}</td>
                  </tr>
                </tbody>
              </table>

              <div className="flex justify-between pt-4 text-xs signature-container">
                <div className="space-y-0.5">
                  <p>ชำระโดย: {detail.payment_method_label} {detail.cheque_no ? `เลขที่ ${detail.cheque_no}` : ""}</p>
                  {detail.ref_transfer_no && <p>เลขที่โอนเงิน: <span className="font-mono">{detail.ref_transfer_no}</span></p>}
                  {!detail.print_extras.hide_note && <p>หมายเหตุ: {detail.notes || "-"}</p>}
                </div>
                <div className="text-center w-48 pt-6 border-t border-slate-400">ผู้รับเงิน / เจ้าหน้าที่การเงิน</div>
              </div>
            </div>
          )}

          {tab === "cancel" && (
            <div id="rgm260-print-cancel" className="border border-slate-300 p-6 space-y-4 rounded bg-white">
              <div className="flex justify-between items-start border-b border-slate-300 pb-3">
                <div>
                  <h2 className="text-base font-bold">{detail.company_name}</h2>
                  <p className="text-slate-600">บริษัท {detail.company_code} · สาขา {detail.branch_code} — {detail.branch_name}</p>
                </div>
                <div className="text-right text-[11px] text-slate-600">
                  <div className="text-sm font-bold text-rose-700">ใบรายการยกเลิกการรับเงินแทน</div>
                  <div>วันที่พิมพ์ {getTodayDmy()} · เวลา {nowTime}</div>
                </div>
              </div>
              <table className="w-full border border-slate-300 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border px-2 py-1.5 text-left">ลูกค้า</th>
                    <th className="border px-2 py-1.5 text-left">ใบคำขอ / วันที่</th>
                    <th className="border px-2 py-1.5 text-left">ใบเสร็จ / วันที่</th>
                    <th className="border px-2 py-1.5 text-left">ประเภท / รายการ</th>
                    <th className="border px-2 py-1.5 text-right">จำนวนเงินยกเลิก</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.allocations.map((a, idx) => (
                    <tr key={a.seq}>
                      <td className="border px-2 py-1.5">{idx === 0 ? `${detail.customer_code} — ${detail.customer_name}` : ""}</td>
                      <td className="border px-2 py-1.5 font-mono">{idx === 0 ? `${a.ref_doc_no || "-"} (${a.ref_date || "-"})` : ""}</td>
                      <td className="border px-2 py-1.5 font-mono">{idx === 0 ? `${detail.doc_no_fmt} (${detail.receipt_date})` : ""}</td>
                      <td className="border px-2 py-1.5">{a.receipt_type} — {a.receipt_type_name}</td>
                      <td className={`border px-2 py-1.5 text-right font-mono ${a.is_cpn ? "text-rose-600" : ""}`}>
                        {a.is_cpn ? `-${fmtMoney(a.amount)}` : fmtMoney(a.amount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={3} className="border px-2 py-1.5">
                      บ.ช.ธนาคาร: <span className="font-mono">{detail.print_extras.crm222_bank_ref || `${detail.bank_code}${detail.cheque_no ? `/${detail.cheque_no}` : ""}` || "-"}</span>
                    </td>
                    <td className="border px-2 py-1.5 text-right">รวมทั้งสิ้น</td>
                    <td className="border px-2 py-1.5 text-right font-mono">{fmtMoney(cancelTotal)}</td>
                  </tr>
                </tbody>
              </table>
              <div className="grid grid-cols-3 gap-6 pt-8 text-center signature-container">
                <div className="border-t border-slate-400 pt-1">ผู้จัดทำ</div>
                <div className="border-t border-slate-400 pt-1">หัวหน้าสำนักงาน</div>
                <div className="border-t border-slate-400 pt-1">ผู้จัดการสาขา</div>
              </div>
            </div>
          )}

          {tab === "wht" && (
            <div id="rgm260-print-wht" className="space-y-4">
              {detail.wht_certs.map((w, idx) => (
                <div key={idx} className="border border-slate-300 p-5 rounded space-y-3 bg-white">
                  <div className="flex justify-between font-bold border-b pb-2">
                    <span>หนังสือรับรองการหักภาษี ณ ที่จ่าย ({w.form_type})</span>
                    <span className="font-mono">เลขที่ {w.cert_dcd}-{w.cert_no_full || w.cert_no}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <p><strong>ผู้มีหน้าที่หักภาษี:</strong> {detail.company_name} (สาขา {detail.branch_code})</p>
                      {w.company_tax_id && <p>เลขประจำตัวผู้เสียภาษีผู้หัก: <span className="font-mono">{w.company_tax_id}</span></p>}
                      {w.company_addr && <p className="text-slate-600">{w.company_addr}</p>}
                    </div>
                    <div className="space-y-1">
                      <p><strong>ผู้ถูกหักภาษี:</strong> {w.payee_name}</p>
                      {w.tax_id && <p>เลขประจำตัวผู้เสียภาษี: <span className="font-mono">{w.tax_id}</span></p>}
                      {(w.payee_addr1 || w.payee_addr2) && (
                        <p className="text-slate-600">ที่อยู่: {w.payee_addr1} {w.payee_addr2}</p>
                      )}
                      <p>วันที่จ่ายเงินได้: {w.doc_date || detail.receipt_date}</p>
                    </div>
                  </div>
                  <table className="w-full border border-slate-300 text-xs">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border px-3 py-1.5 text-left">ประเภทเงินได้พึงประเมินที่จ่าย</th>
                        <th className="border px-3 py-1.5 text-center w-24">วันที่จ่าย</th>
                        <th className="border px-3 py-1.5 text-right w-32">จำนวนเงินที่จ่าย</th>
                        <th className="border px-3 py-1.5 text-right w-32">ภาษีที่หักนำส่ง (3%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border px-3 py-1.5">
                          <div>{w.income_type_name || `ประเภทเงินได้ ${w.income_type || "15"}`}</div>
                          {w.customer_name && <div className="text-[11px] text-slate-500">ลูกค้า: {w.customer_name}</div>}
                        </td>
                        <td className="border px-3 py-1.5 text-center font-mono">{w.doc_date || detail.receipt_date}</td>
                        <td className="border px-3 py-1.5 text-right font-mono">{fmtMoney(w.base_amount)}</td>
                        <td className="border px-3 py-1.5 text-right font-mono font-semibold">{fmtMoney(w.wht_amount)}</td>
                      </tr>
                      <tr className="bg-slate-50 font-bold">
                        <td colSpan={2} className="border px-3 py-1.5">
                          รวมเงินภาษีที่หักนำส่ง ({w.thai_baht})
                        </td>
                        <td className="border px-3 py-1.5 text-right font-mono">{fmtMoney(w.base_amount)}</td>
                        <td className="border px-3 py-1.5 text-right font-mono">{fmtMoney(w.wht_amount)}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div className="grid grid-cols-2 gap-8 pt-8 text-center signature-container">
                    <div className="border-t border-slate-400 pt-1">ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</div>
                    <div className="border-t border-slate-400 pt-1">ผู้รับเงิน / ผู้ถูกหักภาษี</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
