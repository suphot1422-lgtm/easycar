"use client"

import React, { useState } from "react"
import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { Arm150DocumentDetail } from "./types"

interface Arm150PrintModalProps {
  open: boolean
  onClose: () => void
  doc: Arm150DocumentDetail | null
  onMarkPrinted: () => void
}

const BRANCH_ADDRESS_MAP: Record<string, { label: string; addr: string }> = {
  "00": {
    label: "สำนักงานใหญ่",
    addr: "54/3 ม.3 ต.ทับมา อ.เมือง จ.ระยอง 21000",
  },
  "01": {
    label: "สาขาที่ออกใบกำกับภาษี 00001",
    addr: "988 ม.6 ต.มาบยางพร อ.ปลวกแดง จ.ระยอง 21140",
  },
  "02": {
    label: "สาขาที่ออกใบกำกับภาษี 00002",
    addr: "54/7 ม.3 ต.ทับมา อ.เมือง จ.ระยอง 21000",
  },
}

export function Arm150PrintModal({ open, onClose, doc, onMarkPrinted }: Arm150PrintModalProps) {
  const [formKind, setFormKind] = useState<"TAX_NOTE" | "GL_VOUCHER" | "TAX_AUDIT">("TAX_NOTE")

  if (!doc) return null

  const brMeta = BRANCH_ADDRESS_MAP[doc.branch_code] || {
    label: doc.branch_code === "00" ? "สำนักงานใหญ่" : `สาขาที่ ${doc.branch_code.padStart(5, "0")}`,
    addr: "",
  }

  const isCn = doc.doc_group === "15"
  const titleTh = isCn ? "ใบลดหนี้ / ใบกำกับภาษี" : "ใบเพิ่มหนี้ / ใบกำกับภาษี"
  const docDisplayNo = `${doc.doc_code}-${isCn ? "ลด" : "เพิ่ม"}-${doc.doc_no.padStart(6, "0")}`
  const billName = doc.refer_customer_name || doc.customer_name
  const billCode = doc.refer_customer_code || doc.customer_code
  const billAddr1 = doc.refer_customer_addr1 || doc.customer_addr1
  const billAddr2 = doc.refer_customer_addr2 || doc.customer_addr2
  const billTaxId = doc.refer_customer_tax_id || doc.customer_tax_id
  const billBranch = doc.refer_customer_branch_label || doc.customer_branch_label
  const activeItems = doc.items.filter((i) => i.status !== "I" || doc.status === "I")
  const correctValue =
    doc.original_invoice_total > 0
      ? isCn
        ? Math.max(0, doc.original_invoice_total - doc.before_vat)
        : doc.original_invoice_total + doc.before_vat
      : 0

  const handlePrint = () => {
    onMarkPrinted()
    printElement("printable-area", `${titleTh} ${doc.doc_no}`)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent showClose={false} className="max-w-5xl max-h-[92vh] overflow-y-auto p-4">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              ตัวอย่างก่อนพิมพ์เอกสารเลขที่ {doc.doc_no}
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFormKind("TAX_NOTE")}
                className={cn(
                  "rounded px-2.5 py-1 text-xs font-bold",
                  formKind === "TAX_NOTE"
                    ? "bg-rose-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                )}
              >
                {titleTh}
              </button>
              <button
                type="button"
                onClick={() => setFormKind("GL_VOUCHER")}
                className={cn(
                  "rounded px-2.5 py-1 text-xs font-bold",
                  formKind === "GL_VOUCHER"
                    ? "bg-rose-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                )}
              >
                ใบสำคัญลงบัญชีและตัดยอดลูกหนี้
              </button>
              <button
                type="button"
                onClick={() => setFormKind("TAX_AUDIT")}
                className={cn(
                  "rounded px-2.5 py-1 text-xs font-bold",
                  formKind === "TAX_AUDIT"
                    ? "bg-rose-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                )}
              >
                รายงานตรวจสอบภาษีขายและการลงบัญชี
              </button>
              <Button
                type="button"
                size="sm"
                onClick={handlePrint}
                className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold ml-2"
              >
                <Printer className="w-3.5 h-3.5 mr-1" />
                สั่งพิมพ์เอกสาร
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-8 text-xs font-bold">
                ปิดหน้าต่าง
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div id="printable-area" className="bg-white text-slate-900 p-6 border border-slate-300 rounded text-xs space-y-4">
          {formKind === "TAX_NOTE" ? (
            <>
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
                <div>
                  <div className="text-base font-extrabold">{doc.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
                  <div className="text-xs">
                    {brMeta.label} ({doc.branch_code} — {doc.branch_name || "สำนักงานใหญ่"}) • เลขประจำตัวผู้เสียภาษี 0215546000153
                  </div>
                  {brMeta.addr && <div className="text-xs text-slate-700">ที่อยู่: {brMeta.addr}</div>}
                  <div className="text-xs text-slate-600">
                    แผนก: {doc.department_code} {doc.department_name} • คลังสินค้า: {doc.warehouse_code} {doc.warehouse_name}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-extrabold text-rose-700">{titleTh}</div>
                  <div className="text-[11px] font-bold text-slate-600">
                    {doc.status === "I" ? "(เอกสารยกเลิก)" : doc.printed ? "(สำเนาพิมพ์ซ้ำ)" : "(ต้นฉบับ)"}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-3 border border-slate-400 p-3 rounded">
                <div className="col-span-7 space-y-1">
                  <div>
                    <span className="font-bold">รหัสลูกค้า:</span> {billCode} ({billBranch})
                  </div>
                  <div>
                    <span className="font-bold">นามลูกค้า:</span> {billName}
                  </div>
                  <div>
                    <span className="font-bold">ที่อยู่:</span> {billAddr1} {billAddr2}
                  </div>
                  {billTaxId && (
                    <div>
                      <span className="font-bold">เลขประจำตัวผู้เสียภาษีลูกค้า:</span> {billTaxId}
                    </div>
                  )}
                </div>
                <div className="col-span-5 space-y-1 border-l border-slate-300 pl-3">
                  <div>
                    <span className="font-bold">เลขที่เอกสาร:</span> <span className="font-mono font-bold">{docDisplayNo}</span>
                  </div>
                  <div>
                    <span className="font-bold">วันที่เอกสาร:</span> <span className="font-mono">{doc.doc_date}</span>
                  </div>
                  <div>
                    <span className="font-bold">วันครบกำหนดชำระ:</span> <span className="font-mono">{doc.due_date || doc.doc_date}</span>
                  </div>
                  <div>
                    <span className="font-bold">กิจกรรม:</span> {doc.doc_type_desc}
                  </div>
                </div>
              </div>

              {doc.chassis_no && (
                <div className="border border-slate-300 bg-slate-50 px-3 py-1.5 rounded flex flex-wrap gap-6 text-xs">
                  <span><strong>เลขตัวถังรถ:</strong> {doc.chassis_no}</span>
                  {doc.engine_no && <span><strong>เลขเครื่องยนต์:</strong> {doc.engine_no}</span>}
                  {doc.model_name && <span><strong>รุ่นรถ:</strong> {doc.model_name}</span>}
                </div>
              )}

              <table className="w-full border-collapse border border-slate-400 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-2 py-1.5 w-10 text-center">ลำดับ</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-32 text-left">รหัสสินค้า</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">รายการและคำอธิบาย</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-24 text-right">จำนวน</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-28 text-right">ราคาต่อหน่วย</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-28 text-right">จำนวนเงิน</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-28 text-center">ใบกำกับเดิม</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-24 text-center">วันที่เดิม</th>
                  </tr>
                </thead>
                <tbody>
                  {activeItems.map((ln, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">
                        {ln.product_code} {ln.color_code ? `(${ln.color_code})` : ""}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">{ln.description}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                        {ln.qty_major} {ln.unit_major}
                        {ln.qty_minor > 0 ? ` / ${ln.qty_minor} ${ln.unit_minor}` : ""}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                        {formatCurrency(ln.unit_price_major)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">
                        {formatCurrency(ln.amount)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                        {ln.ref_invoice_no || doc.ref_invoice_no || "-"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                        {ln.ref_invoice_date || doc.ref_invoice_date || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid grid-cols-12 gap-3 border border-slate-400 p-3 rounded">
                <div className="col-span-7 flex flex-col justify-between space-y-2">
                  <div>
                    <div className="font-bold underline mb-1">เหตุผลในการออก{isCn ? "ใบลดหนี้" : "ใบเพิ่มหนี้"}:</div>
                    <div>1. {doc.reason_1 || "-"}</div>
                    {doc.reason_2 && <div>2. {doc.reason_2}</div>}
                    {doc.reason_3 && <div>3. {doc.reason_3}</div>}
                  </div>
                  <div className="border-t border-slate-300 pt-2 font-bold">
                    ตัวอักษร: ({thaiBahtText(doc.total_amount)})
                  </div>
                </div>
                <div className="col-span-5 space-y-1 border-l border-slate-300 pl-3">
                  <div className="flex justify-between">
                    <span>มูลค่าสินค้าตามใบกำกับภาษีเดิม</span>
                    <span className="font-mono">{formatCurrency(doc.original_invoice_total)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>มูลค่าสินค้าที่ถูกต้อง</span>
                    <span className="font-mono">{formatCurrency(correctValue)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>ผลต่างมูลค่าสินค้าก่อนภาษี</span>
                    <span className="font-mono">{formatCurrency(doc.before_vat)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ภาษีมูลค่าเพิ่ม ({doc.vat_flag === "Y" ? `${doc.vat_rate}%` : "0%"})</span>
                    <span className="font-mono">{formatCurrency(doc.vat_amount)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-900 pt-1 text-sm font-extrabold">
                    <span>รวมจำนวนเงินทั้งสิ้น</span>
                    <span className="font-mono">{formatCurrency(doc.total_amount)}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-4 pt-6 text-center text-xs">
                <div className="border-t border-slate-400 pt-2">ผู้รับเอกสาร / ลูกค้า</div>
                <div className="border-t border-slate-400 pt-2">ผู้จัดทำ</div>
                <div className="border-t border-slate-400 pt-2">ผู้ตรวจสอบ</div>
                <div className="border-t border-slate-400 pt-2">ผู้อนุมัติ</div>
              </div>
            </>
          ) : formKind === "GL_VOUCHER" ? (
            <>
              <div className="flex justify-between items-center border-b-2 border-slate-900 pb-2">
                <div>
                  <div className="text-base font-extrabold">{doc.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
                  <div className="text-xs">ใบสำคัญการลงบัญชีแยกประเภทและรายละเอียดการตัดยอดใบกำกับลูกหนี้</div>
                </div>
                <div className="text-right font-mono text-xs">
                  <div>เลขที่ใบสำคัญ: 417/{doc.doc_no.padStart(6, "0")}</div>
                  <div>งวดบัญชี: {doc.gl_period} • วันที่: {doc.doc_date}</div>
                </div>
              </div>

              <div className="text-xs font-bold">1. รายการลงบัญชีแยกประเภท</div>
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-2 py-1 w-12">ลำดับ</th>
                    <th className="border border-slate-400 px-2 py-1 w-32 text-left">รหัสบัญชี</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">ชื่อบัญชีและคำอธิบาย</th>
                    <th className="border border-slate-400 px-2 py-1 w-32 text-right">เดบิต</th>
                    <th className="border border-slate-400 px-2 py-1 w-32 text-right">เครดิต</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.gl_entries.map((g, i) => (
                    <tr key={i}>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{g.seq}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono font-bold">{g.acc_code}</td>
                      <td className="border border-slate-300 px-2 py-1">{g.acc_name || g.narration}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                        {g.dcr === "D" ? formatCurrency(g.amt) : "0.00"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                        {g.dcr === "C" ? formatCurrency(g.amt) : "0.00"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="text-xs font-bold pt-2">2. รายการตัดยอดใบกำกับภาษีตั้งหนี้</div>
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-2 py-1 w-12">ลำดับ</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">เลขที่ใบกำกับตั้งหนี้</th>
                    <th className="border border-slate-400 px-2 py-1 w-28 text-center">วันที่ใบกำกับ</th>
                    <th className="border border-slate-400 px-2 py-1 w-32 text-right">ยอดตามใบกำกับ</th>
                    <th className="border border-slate-400 px-2 py-1 w-32 text-right">ยอดที่จัดสรร</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.settlements.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="border border-slate-300 px-2 py-2 text-center">
                        ไม่มีรายการตัดใบกำกับ (ตั้งพักยอดทั้งจำนวน {formatCurrency(doc.unallocated_amount)} บาท)
                      </td>
                    </tr>
                  ) : (
                    doc.settlements.map((s, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-300 px-2 py-1 text-center font-mono">{idx + 1}</td>
                        <td className="border border-slate-300 px-2 py-1 font-mono">{s.invoice_doc_code}/{s.invoice_no}</td>
                        <td className="border border-slate-300 px-2 py-1 text-center font-mono">{s.invoice_date}</td>
                        <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatCurrency(s.invoice_amount)}</td>
                        <td className="border border-slate-300 px-2 py-1 text-right font-mono font-bold">{formatCurrency(s.allocated_amount)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </>
          ) : (
            <>
              <div className="flex justify-between items-center border-b-2 border-slate-900 pb-2">
                <div>
                  <div className="text-base font-extrabold">{doc.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
                  <div className="text-xs font-bold">รายงานตรวจสอบภาษีขายและการลงบัญชี ({brMeta.label})</div>
                </div>
                <div className="text-right font-mono text-xs">
                  <div>รหัสเอกสาร: {doc.doc_code} • เลขที่: {doc.doc_no.padStart(6, "0")}</div>
                  <div>งวดบัญชี: {doc.gl_period} • วันที่เอกสาร: {doc.doc_date}</div>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 border border-slate-400 p-2 rounded text-xs bg-slate-50">
                <div><span className="font-bold">เลขที่อ้างอิงภาษี:</span> <span className="font-mono">{doc.vat_entry?.rno || `417/${doc.doc_no.padStart(6, "0")}`}</span></div>
                <div><span className="font-bold">ใบกำกับอ้างอิงเดิม:</span> <span className="font-mono">{doc.ref_invoice_no || "-"}</span></div>
                <div><span className="font-bold">ฐานภาษีขาย:</span> <span className="font-mono">{formatCurrency(doc.vat_entry ? doc.vat_entry.base_amt : isCn ? -doc.before_vat : doc.before_vat)}</span></div>
                <div><span className="font-bold">ภาษีมูลค่าเพิ่ม ({doc.vat_flag === "Y" ? `${doc.vat_rate}%` : "0%"}):</span> <span className="font-mono">{formatCurrency(doc.vat_entry ? doc.vat_entry.vat_amt : isCn ? -doc.vat_amount : doc.vat_amount)}</span></div>
              </div>
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-2 py-1 w-10 text-center">ลำดับ</th>
                    <th className="border border-slate-400 px-2 py-1 w-20 text-center">สาขา/แผนก</th>
                    <th className="border border-slate-400 px-2 py-1 w-28 text-left">รหัสบัญชี</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">ชื่อบัญชีและคำอธิบายรายการ</th>
                    <th className="border border-slate-400 px-2 py-1 w-28 text-right">เดบิต</th>
                    <th className="border border-slate-400 px-2 py-1 w-28 text-right">เครดิต</th>
                    <th className="border border-slate-400 px-2 py-1 w-20 text-center">สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.gl_entries.map((g, i) => (
                    <tr key={i}>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{g.seq}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{g.pfx || `${doc.branch_code}${doc.department_code}`}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono font-bold">{g.acc_code}</td>
                      <td className="border border-slate-300 px-2 py-1">{g.acc_name || g.narration}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">{g.dcr === "D" ? formatCurrency(g.amt) : "0.00"}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">{g.dcr === "C" ? formatCurrency(g.amt) : "0.00"}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center">{g.sts === "I" ? "ยกเลิก" : "ปกติ"}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={4} className="border border-slate-400 px-2 py-1 text-right">รวมยอดตามเลขที่เอกสาร</td>
                    <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatCurrency(doc.gl_entries.reduce((s, g) => s + (g.dcr === "D" ? g.amt : 0), 0))}</td>
                    <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatCurrency(doc.gl_entries.reduce((s, g) => s + (g.dcr === "C" ? g.amt : 0), 0))}</td>
                    <td className="border border-slate-400 px-2 py-1 text-center">สมดุล</td>
                  </tr>
                </tbody>
              </table>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
