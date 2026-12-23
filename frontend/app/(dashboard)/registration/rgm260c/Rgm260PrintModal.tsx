"use client"

import React, { useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { fmtMoney, Rgm260ReceiptDetail } from "./types"

interface Props {
  detail: Rgm260ReceiptDetail
  onClose: () => void
  isReprint?: boolean
}

export function Rgm260PrintModal({ detail, onClose, isReprint = false }: Props) {
  const [tab, setTab] = useState<"receipt" | "cancel" | "wht">(
    detail.is_cancelled ? "cancel" : "receipt"
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:bg-white print:p-0">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col print:shadow-none print:border-0 print:max-h-none">
        <div className="px-5 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50 rounded-t-xl print:hidden">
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
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> พิมพ์เอกสาร
            </Button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto text-xs text-slate-900 space-y-4">
          {tab === "receipt" && (
            <div className="border border-slate-300 p-6 space-y-4 rounded">
              <div className="flex justify-between items-start border-b border-slate-300 pb-3">
                <div>
                  <h2 className="text-base font-bold">{detail.company_name}</h2>
                  <p className="text-slate-600">สาขา {detail.branch_code} {detail.branch_name}</p>
                </div>
                <div className="text-right">
                  {isReprint && (
                    <div className="text-[11px] font-bold text-rose-600 mb-0.5">* พิมพ์ซ้ำ *</div>
                  )}
                  <div className="text-base font-bold">ใบรับเงินแทน</div>
                  <div className="font-mono font-semibold">เลขที่ {detail.doc_prefix}{detail.doc_no_fmt}</div>
                  <div>วันที่ {detail.receipt_date}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-b border-slate-200 pb-3">
                <div>
                  <p><span className="text-slate-500">ได้รับเงินจาก: </span><strong>{detail.customer_name}</strong> ({detail.customer_code})</p>
                  {detail.print_extras.tax_id && <p><span className="text-slate-500">เลขประจำตัวผู้เสียภาษี: </span>{detail.print_extras.tax_id}</p>}
                  <p className="text-slate-600">{detail.print_extras.addr1} {detail.print_extras.addr2} {detail.print_extras.addr3}</p>
                  {detail.print_extras.contract_no && <p><span className="text-slate-500">เลขที่สัญญา: </span>{detail.print_extras.contract_no}</p>}
                </div>
                <div className="text-right space-y-0.5">
                  {detail.print_extras.model_name && <p>รุ่นรถ: {detail.print_extras.model_name}</p>}
                  {detail.print_extras.chassis_no && <p>เลขตัวถัง: {detail.print_extras.chassis_no}</p>}
                  {detail.print_extras.engine_no && <p>เลขเครื่อง: {detail.print_extras.engine_no}</p>}
                  {detail.print_extras.reg_plate && <p>ทะเบียนรถ: {detail.print_extras.reg_plate}</p>}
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
                        <td className="border border-slate-200 px-3 py-1.5 text-right font-semibold">
                          {a.is_cpn ? `(${fmtMoney(a.net_amount)})` : fmtMoney(a.net_amount)}
                        </td>
                      </tr>
                      {a.has_vat_split && a.vat_amount > 0 && (
                        <tr>
                          <td className="border border-slate-200 px-3 py-1"></td>
                          <td className="border border-slate-200 px-3 py-1"></td>
                          <td className="border border-slate-200 px-3 py-1 text-slate-600 pl-6">ภาษีมูลค่าเพิ่ม 7%</td>
                          <td className="border border-slate-200 px-3 py-1 text-right">{fmtMoney(a.vat_amount)}</td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={3} className="border border-slate-300 px-3 py-2">
                      รวมเป็นเงินทั้งสิ้น ({detail.thai_baht})
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right">{fmtMoney(detail.crm221_total)}</td>
                  </tr>
                </tbody>
              </table>

              <div className="flex justify-between pt-4 text-xs">
                <div className="space-y-0.5">
                  <p>ชำระโดย: {detail.payment_method_label} {detail.cheque_no ? `เลขที่ ${detail.cheque_no}` : ""}</p>
                  {detail.ref_transfer_no && <p>เลขที่โอนเงิน: {detail.ref_transfer_no}</p>}
                  <p>หมายเหตุ: {detail.notes || "-"}</p>
                </div>
                <div className="text-center w-48 pt-6 border-t border-slate-400">ผู้รับเงิน / เจ้าหน้าที่การเงิน</div>
              </div>
            </div>
          )}

          {tab === "cancel" && (
            <div className="border border-slate-300 p-6 space-y-4 rounded">
              <div className="text-center border-b border-slate-300 pb-3">
                <h2 className="text-base font-bold">{detail.company_name}</h2>
                <h3 className="text-sm font-bold text-rose-700 mt-1">ใบรายการยกเลิกการรับเงินแทน</h3>
                <p>สาขา {detail.branch_code} {detail.branch_name} · เลขที่ใบเสร็จ {detail.doc_prefix}{detail.doc_no_fmt} · วันที่ {detail.receipt_date}</p>
              </div>
              <table className="w-full border border-slate-300">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border px-2 py-1.5 text-left">เลขที่ใบเสร็จ</th>
                    <th className="border px-2 py-1.5 text-left">วันที่ใบเสร็จ</th>
                    <th className="border px-2 py-1.5 text-left">ลูกค้า</th>
                    <th className="border px-2 py-1.5 text-left">เลขที่ใบคำขอ</th>
                    <th className="border px-2 py-1.5 text-left">รหัสธนาคาร/เช็ค</th>
                    <th className="border px-2 py-1.5 text-left">ประเภทรายการ</th>
                    <th className="border px-2 py-1.5 text-right">จำนวนเงินยกเลิก</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.allocations.map((a) => (
                    <tr key={a.seq}>
                      <td className="border px-2 py-1.5 font-mono">{detail.doc_prefix}{detail.doc_no_fmt}</td>
                      <td className="border px-2 py-1.5">{detail.receipt_date}</td>
                      <td className="border px-2 py-1.5">{detail.customer_code} {detail.customer_name}</td>
                      <td className="border px-2 py-1.5">{a.ref_doc_no || "-"} ({a.ref_date || "-"})</td>
                      <td className="border px-2 py-1.5 font-mono">{detail.bank_code || "-"}{detail.cheque_no ? ` / ${detail.cheque_no}` : ""}</td>
                      <td className="border px-2 py-1.5">{a.receipt_type} — {a.receipt_type_name}</td>
                      <td className="border px-2 py-1.5 text-right">{fmtMoney(a.amount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={6} className="border px-2 py-1.5 text-right">รวมทั้งสิ้น ({detail.thai_baht})</td>
                    <td className="border px-2 py-1.5 text-right">{fmtMoney(detail.crm221_total)}</td>
                  </tr>
                </tbody>
              </table>
              <div className="grid grid-cols-3 gap-6 pt-8 text-center">
                <div className="border-t border-slate-400 pt-1">ผู้จัดทำ</div>
                <div className="border-t border-slate-400 pt-1">หัวหน้าสำนักงาน</div>
                <div className="border-t border-slate-400 pt-1">ผู้จัดการสาขา</div>
              </div>
            </div>
          )}

          {tab === "wht" && (
            <div className="space-y-4">
              {detail.wht_certs.map((w, idx) => (
                <div key={idx} className="border border-slate-300 p-5 rounded space-y-3">
                  <div className="flex justify-between font-bold border-b pb-2">
                    <span>หนังสือรับรองการหักภาษี ณ ที่จ่าย ({w.form_type})</span>
                    <span>เลขที่ {w.cert_dcd}-{w.cert_no}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <p><strong>ผู้มีหน้าที่หักภาษี:</strong> {detail.company_name} (สาขา {detail.branch_code})</p>
                      <p><strong>ผู้ถูกหักภาษี:</strong> {w.payee_name}</p>
                      {(w.payee_addr1 || w.payee_addr2) && (
                        <p className="text-slate-600">ที่อยู่: {w.payee_addr1} {w.payee_addr2}</p>
                      )}
                      {w.tax_id && <p>เลขประจำตัวผู้เสียภาษี: {w.tax_id}</p>}
                    </div>
                    <div className="text-right space-y-1">
                      <p>วันที่ออกหนังสือ: {w.doc_date || detail.receipt_date}</p>
                      <p>รหัสประเภทเงินได้: {w.income_type || "15"}</p>
                    </div>
                  </div>
                  <table className="w-full border border-slate-300 text-xs">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border px-3 py-1.5 text-left">รายการเงินได้</th>
                        <th className="border px-3 py-1.5 text-right w-36">จำนวนเงินที่จ่าย</th>
                        <th className="border px-3 py-1.5 text-right w-32">ภาษีหัก ณ ที่จ่าย (3%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border px-3 py-1.5">เงินรับแทนค่าทะเบียน / ค่าบริการ (รหัส {w.income_type || "15"})</td>
                        <td className="border px-3 py-1.5 text-right">{fmtMoney(w.base_amount)}</td>
                        <td className="border px-3 py-1.5 text-right font-semibold">{fmtMoney(w.wht_amount)}</td>
                      </tr>
                      <tr className="bg-slate-50 font-bold">
                        <td colSpan={2} className="border px-3 py-1.5">รวมฐานเงินได้ที่จ่าย ({w.thai_baht})</td>
                        <td className="border px-3 py-1.5 text-right">{fmtMoney(w.wht_amount)}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div className="grid grid-cols-2 gap-8 pt-8 text-center">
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
