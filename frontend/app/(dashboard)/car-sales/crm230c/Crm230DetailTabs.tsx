"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { CheckCircle2, AlertTriangle, Search, X } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, cn } from "@/lib/utils"
import { CarOrderDetail, LookupItem } from "./types"

const REMARK_CHIPS = [
  "เอกสารครบถ้วน สมบูรณ์",
  "ผ่านการตรวจสอบสินเชื่อแล้ว",
  "รับชำระเงินดาวน์ครบถ้วน",
  "ส่งมอบรถยนต์ตามกำหนด",
  "อนุมัติการขายเงื่อนไขพิเศษ",
  "ไฟแนนซ์ผ่านการอนุมัติแล้ว",
]

interface Crm230DetailTabsProps {
  detail: CarOrderDetail
  appFlag: "Y" | "N"
  setAppFlag: (v: "Y" | "N") => void
  rejCode: string
  setRejCode: (v: string) => void
  rejName: string
  approvalDate: string
  setApprovalDate: (v: string) => void
  note1: string
  setNote1: (v: string) => void
  note2: string
  setNote2: (v: string) => void
  note3: string
  setNote3: (v: string) => void
  errorField: string | null
  clearError: () => void
  onOpenRejectLookup: () => void
  rejectReasons: LookupItem[]
}

export function Crm230DetailTabs({
  detail,
  appFlag,
  setAppFlag,
  rejCode,
  setRejCode,
  rejName,
  approvalDate,
  setApprovalDate,
  note1,
  setNote1,
  note2,
  setNote2,
  note3,
  setNote3,
  errorField,
  clearError,
  onOpenRejectLookup,
  rejectReasons,
}: Crm230DetailTabsProps) {
  const [activeTab, setActiveTab] = useState<"approval" | "accessories" | "expenses" | "deposits" | "gl">("approval")

  const matchedRej = rejectReasons.find((r) => r.code === rejCode.trim())
  const displayRejName = rejName || matchedRej?.name || ""
  const readOnly = detail.is_approved || detail.status === "C" || detail.status === "I"

  const tabs = [
    { id: "approval" as const, label: "บันทึกการอนุมัติและตรวจสอบสิทธิ์" },
    { id: "accessories" as const, label: `อุปกรณ์ตกแต่ง (${detail.accessories.length})` },
    { id: "expenses" as const, label: `ค่าใช้จ่าย/รายรับ (${detail.bikexp_items.length})` },
    { id: "deposits" as const, label: `เงินมัดจำ (${detail.deposits.length})` },
    { id: "gl" as const, label: `รายการลงบัญชี (${detail.gl_entries.length})` },
  ]

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-xs">
      {/* แถบแท็บด้านบน */}
      <div className="flex items-center gap-1 px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 shrink-0 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold whitespace-nowrap transition-colors",
              activeTab === t.id
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* พื้นที่เนื้อหา */}
      <div className="flex-1 min-h-0 overflow-auto p-3">
        {activeTab === "approval" && (
          <div className="space-y-3 text-xs">
            {/* ผลการตรวจสอบสิทธิ์อัตโนมัติ */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <div className={cn("p-2 rounded border flex items-center gap-2", detail.chk04.checks.stock_ok ? "border-emerald-200 bg-emerald-50/60 text-emerald-800" : "border-amber-200 bg-amber-50/70 text-amber-800")}>
                {detail.chk04.checks.stock_ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <div>
                  <div className="font-bold">สต็อกรถยนต์</div>
                  <div>{detail.chk04.checks.stock_ok ? `พร้อมขาย (${detail.chk04.checks.stock_qty} คัน)` : "ไม่พบสต็อก/สต็อกไม่พอ"}</div>
                </div>
              </div>
              <div className={cn("p-2 rounded border flex items-center gap-2", detail.chk04.checks.price_ok ? "border-emerald-200 bg-emerald-50/60 text-emerald-800" : "border-amber-200 bg-amber-50/70 text-amber-800")}>
                {detail.chk04.checks.price_ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <div>
                  <div className="font-bold">ราคามาตรฐาน</div>
                  <div>{detail.chk04.checks.price_ok ? "ผ่านเกณฑ์ราคา" : `ต่ำกว่ามาตรฐาน (${formatCurrency(detail.chk04.checks.std_price)})`}</div>
                </div>
              </div>
              <div className={cn("p-2 rounded border flex items-center gap-2", detail.chk04.checks.ar_balance_ok ? "border-emerald-200 bg-emerald-50/60 text-emerald-800" : "border-amber-200 bg-amber-50/70 text-amber-800")}>
                {detail.chk04.checks.ar_balance_ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <div>
                  <div className="font-bold">ยอดค้างชำระใบจอง</div>
                  <div>{detail.chk04.checks.ar_balance_ok ? "ไม่มีค้างชำระ" : `ค้าง ${formatCurrency(detail.chk04.checks.ar_balance)} บ.`}</div>
                </div>
              </div>
              <div className={cn("p-2 rounded border flex items-center gap-2", detail.chk04.checks.date_ok ? "border-emerald-200 bg-emerald-50/60 text-emerald-800" : "border-amber-200 bg-amber-50/70 text-amber-800")}>
                {detail.chk04.checks.date_ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <div>
                  <div className="font-bold">วันที่รับมัดจำ</div>
                  <div>{detail.chk04.checks.date_ok ? "ถูกต้องตามงวด" : "วันที่รับเงินมากกว่าวันที่อนุมัติ"}</div>
                </div>
              </div>
            </div>

            {/* ฟอร์มบันทึกการอนุมัติ */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/30">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">ผลการพิจารณา *</label>
                  <select
                    disabled={readOnly}
                    value={appFlag}
                    onChange={(e) => {
                      const val = e.target.value as "Y" | "N"
                      setAppFlag(val)
                      if (val === "Y") setRejCode("")
                      clearError()
                    }}
                    className={cn(
                      "h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold",
                      errorField === "app_flag" && "!bg-rose-50 !border-rose-400 text-rose-700"
                    )}
                  >
                    <option value="Y">อนุมัติการขาย</option>
                    <option value="N">ไม่อนุมัติ / ปฏิเสธ</option>
                  </select>
                </div>

                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">วันที่อนุมัติ *</label>
                  <div className="flex-1">
                    <AS400DatePicker
                      value={approvalDate}
                      onChange={(v) => {
                        setApprovalDate(v)
                        clearError()
                      }}
                      disabled={readOnly}
                      className={cn("h-7 text-xs", errorField === "approval_date" && "!bg-rose-50 !border-rose-400")}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0">
                    งวด {approvalDate && approvalDate.length >= 8 ? `${approvalDate.slice(3, 5)}/${approvalDate.slice(6, 8)}` : "-"}
                  </span>
                </div>

                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">เลขที่อนุมัติ</label>
                  <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {detail.approval_no > 0 ? detail.approval_no : "(รันเลขที่อัตโนมัติเมื่อบันทึกอนุมัติ)"}
                  </div>
                </div>
              </div>

              {appFlag === "N" && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">เหตุผลที่ไม่อนุมัติ *</label>
                  <Input
                    disabled={readOnly}
                    value={rejCode}
                    onChange={(e) => {
                      setRejCode(e.target.value)
                      clearError()
                    }}
                    placeholder="รหัสเหตุผล"
                    className={cn(
                      "h-7 w-24 text-xs font-mono",
                      errorField === "rej_code" && "!bg-rose-50 !border-rose-400 text-rose-700"
                    )}
                  />
                  <div className="h-7 flex-1 min-w-[180px] px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200">
                    {displayRejName || "-"}
                  </div>
                  {!readOnly && (
                    <>
                      <Button type="button" size="sm" onClick={onOpenRejectLookup} className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1">
                        <Search className="w-3.5 h-3.5" />
                        <span>ค้นหา</span>
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setRejCode("")} className="h-7 px-2 text-xs">
                        <X className="w-3.5 h-3.5" />
                        <span>ล้าง</span>
                      </Button>
                    </>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-300 mr-1">ข้อความด่วน:</span>
                  {!readOnly && REMARK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        if (!note1) setNote1(chip)
                        else if (!note2) setNote2(chip)
                        else setNote3(chip)
                      }}
                      className="px-2 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px]"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <Input disabled={readOnly} value={note1} onChange={(e) => setNote1(e.target.value)} maxLength={30} placeholder="หมายเหตุบรรทัดที่ 1" className="h-7 text-xs" />
                  <Input disabled={readOnly} value={note2} onChange={(e) => setNote2(e.target.value)} maxLength={30} placeholder="หมายเหตุบรรทัดที่ 2" className="h-7 text-xs" />
                  <Input disabled={readOnly} value={note3} onChange={(e) => setNote3(e.target.value)} maxLength={30} placeholder="หมายเหตุบรรทัดที่ 3" className="h-7 text-xs" />
                </div>
              </div>
            </div>
          </div>
        )}


        {activeTab === "accessories" && (
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow>
                <TableHead className="py-1.5 px-2 w-10">#</TableHead>
                <TableHead className="py-1.5 px-2">รหัสสินค้า</TableHead>
                <TableHead className="py-1.5 px-2">รายละเอียดอุปกรณ์ / ของแถม</TableHead>
                <TableHead className="py-1.5 px-2 text-right">จำนวน</TableHead>
                <TableHead className="py-1.5 px-2 text-right">ราคา/หน่วย</TableHead>
                <TableHead className="py-1.5 px-2 text-right">จำนวนเงิน</TableHead>
                <TableHead className="py-1.5 px-2 text-center">ประเภท</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.accessories.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center py-6 text-slate-400">ไม่มีรายการอุปกรณ์ตกแต่งหรือของแถม</TableCell></TableRow>
              ) : detail.accessories.map((a) => (
                <TableRow key={a.seq_no}>
                  <TableCell className="py-1.5 px-2 font-mono">{a.seq_no}</TableCell>
                  <TableCell className="py-1.5 px-2 font-mono">{a.item_code}</TableCell>
                  <TableCell className="py-1.5 px-2">{a.item_name}</TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono">{a.qty1}</TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono">{formatCurrency(a.unit_price1)}</TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono">{formatCurrency(a.total_amount)}</TableCell>
                  <TableCell className="py-1.5 px-2 text-center">{a.is_free ? "ของแถม" : "คิดเงิน"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {activeTab === "expenses" && (
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow>
                <TableHead className="py-1.5 px-2 w-10">#</TableHead>
                <TableHead className="py-1.5 px-2 w-24">รหัส</TableHead>
                <TableHead className="py-1.5 px-2">รายการค่าใช้จ่าย / รายรับอื่นๆ</TableHead>
                <TableHead className="py-1.5 px-2 text-center w-24">ฝั่งรายการ</TableHead>
                <TableHead className="py-1.5 px-2 text-right w-32">จำนวนเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.bikexp_items.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-6 text-slate-400">ไม่มีรายการค่าใช้จ่ายหรือรายรับอื่นๆ</TableCell></TableRow>
              ) : detail.bikexp_items.map((e) => (
                <TableRow key={e.seq_no}>
                  <TableCell className="py-1.5 px-2 font-mono">{e.seq_no}</TableCell>
                  <TableCell className="py-1.5 px-2 font-mono">{e.code}</TableCell>
                  <TableCell className="py-1.5 px-2">{e.name}</TableCell>
                  <TableCell className="py-1.5 px-2 text-center">{e.dc_flag === "-" ? "รายรับ (-)" : "ค่าใช้จ่าย (+)"}</TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono">{formatCurrency(e.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {activeTab === "deposits" && (
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow>
                <TableHead className="py-1.5 px-2">เลขที่ใบรับ</TableHead>
                <TableHead className="py-1.5 px-2">วันที่รับ</TableHead>
                <TableHead className="py-1.5 px-2">ประเภท</TableHead>
                <TableHead className="py-1.5 px-2">ธนาคาร / เลขเช็ค</TableHead>
                <TableHead className="py-1.5 px-2">รายละเอียด</TableHead>
                <TableHead className="py-1.5 px-2 text-right">จำนวนเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.deposits.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">ไม่มีรายการรับเงินมัดจำ / รับล่วงหน้า</TableCell></TableRow>
              ) : detail.deposits.map((d, idx) => (
                <TableRow key={idx}>
                  <TableCell className="py-1.5 px-2 font-mono font-bold">{d.doc_no}</TableCell>
                  <TableCell className="py-1.5 px-2 font-mono">{d.doc_date_formatted}</TableCell>
                  <TableCell className="py-1.5 px-2">{d.pay_type}</TableCell>
                  <TableCell className="py-1.5 px-2 font-mono">{d.bank_code} {d.cheque_no}</TableCell>
                  <TableCell className="py-1.5 px-2">{d.narration}</TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono font-semibold">{formatCurrency(d.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {activeTab === "gl" && (
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow>
                <TableHead className="py-1.5 px-2 w-10">#</TableHead>
                <TableHead className="py-1.5 px-2 w-28">รหัสบัญชี</TableHead>
                <TableHead className="py-1.5 px-2">ชื่อบัญชี</TableHead>
                <TableHead className="py-1.5 px-2">คำอธิบาย</TableHead>
                <TableHead className="py-1.5 px-2 text-right w-28">เดบิต</TableHead>
                <TableHead className="py-1.5 px-2 text-right w-28">เครดิต</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.gl_entries.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">ยังไม่มีรายการลงบัญชี (จะสร้างอัตโนมัติเมื่ออนุมัติขาย)</TableCell></TableRow>
              ) : detail.gl_entries.map((g) => (
                <TableRow key={g.seq_no}>
                  <TableCell className="py-1.5 px-2 font-mono">{g.seq_no}</TableCell>
                  <TableCell className="py-1.5 px-2 font-mono font-semibold">{g.account_code}</TableCell>
                  <TableCell className="py-1.5 px-2">{g.account_name || "-"}</TableCell>
                  <TableCell className="py-1.5 px-2">{g.narration}</TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono">{g.dc_flag === "D" ? formatCurrency(g.amount) : "-"}</TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono">{g.dc_flag === "C" ? formatCurrency(g.amount) : "-"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  )
}
