"use client"

import { useState } from "react"
import { FileText, Landmark } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { BankOption, OtherReceiptFormState, PAYMENT_METHOD_OPTIONS } from "./types"

interface Crm280DetailTabsProps {
  formData: OtherReceiptFormState
  banks: BankOption[]
}

export function Crm280DetailTabs({ formData, banks }: Crm280DetailTabsProps) {
  const [activeTab, setActiveTab] = useState<"summary" | "gl">("summary")

  const bankObj = banks.find((b) => b.code === formData.bank_code)
  const bankAcc = bankObj?.gl_account ? String(bankObj.gl_account).padStart(6, "0") : "280000"
  const creditAcc =
    formData.customer_code === "2994499"
      ? "923240"
      : formData.customer_code === "2995599"
      ? "931300"
      : (formData.credit_account_code || "").trim() || "(ตามผังบัญชีลูกค้า)"
  const pfx = `${formData.branch_code || "00"}01`

  const previewGl =
    formData.gl_entries && formData.gl_entries.length > 0
      ? formData.gl_entries
      : [
          {
            seq: 1,
            account_code: `${pfx}-${bankAcc}`,
            dcr: "D",
            amount: formData.amount || 0,
            narration: formData.narration || `รับเงิน ${formData.customer_name}`,
            cheque_no: formData.cheque_no || "",
          },
          {
            seq: 2,
            account_code: `${pfx}-${creditAcc}`,
            dcr: "C",
            amount: formData.amount || 0,
            narration: formData.narration || `รับเงิน ${formData.customer_name}`,
            cheque_no: formData.cheque_no || "",
          },
        ]

  const payMethodLabel =
    PAYMENT_METHOD_OPTIONS.find((p) => p.value === formData.payment_type)?.label || "-"

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
      {/* Toolbar */}
      <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("summary")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "summary"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
            )}
          >
            <FileText className="w-3.5 h-3.5" />
            2. รายละเอียดการรับเงินและข้อมูลรถ
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("gl")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "gl"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
            )}
          >
            <Landmark className="w-3.5 h-3.5" />
            รายการลงบัญชีแยกประเภท
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-auto p-3">
        {activeTab === "summary" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="border border-slate-200 dark:border-slate-800 rounded p-3 space-y-1.5">
              <div className="font-bold text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1">
                ข้อมูลผู้จ่ายเงินและการรับชำระ
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">รหัสผู้จ่าย / คู่ค้า:</span>
                <span className="font-mono font-semibold">{formData.customer_code || "-"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ชื่อผู้จ่าย:</span>
                <span className="font-semibold">{formData.customer_name || "-"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">วิธีรับเงิน:</span>
                <span>{payMethodLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ธนาคาร:</span>
                <span>{formData.bank_code ? `${formData.bank_code} — ${formData.bank_name}` : "-"}</span>
              </div>
              {(formData.payment_type === "2" || formData.payment_type === "3") && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-500">เลขที่เช็ค / อ้างอิง:</span>
                    <span className="font-mono">{formData.cheque_no || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">วันที่เช็ค / เคลียริ่ง:</span>
                    <span>
                      {formData.cheque_date || "-"} ({formData.clearing_type === "U" ? "นอกเขต" : "ในเขต"})
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded p-3 space-y-1.5">
              <div className="font-bold text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1">
                ข้อมูลใบสั่งจองและรถยนต์ (ถ้ามี)
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">เลขที่ใบสั่งจอง:</span>
                <span className="font-mono font-semibold">
                  {formData.order_no ? `${formData.order_year}/${String(formData.order_no).padStart(6, "0")}` : "-"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">เลขตัวถัง / คัสซี:</span>
                <span className="font-mono">{formData.chassis_no || "-"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">แบบรถ / รุ่น:</span>
                <span>{formData.model_name || "-"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">หมายเหตุลงบัญชี:</span>
                <span className="text-right max-w-[260px] truncate">{formData.narration || "-"}</span>
              </div>
            </div>
          </div>
        ) : (
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
                <TableHead className="w-10 py-1.5 px-2 text-center font-bold">#</TableHead>
                <TableHead className="py-1.5 px-2 font-bold">รหัสบัญชี</TableHead>
                <TableHead className="py-1.5 px-2 font-bold">คำอธิบายรายการ</TableHead>
                <TableHead className="w-28 py-1.5 px-2 text-right font-bold">เดบิต (บาท)</TableHead>
                <TableHead className="w-28 py-1.5 px-2 text-right font-bold">เครดิต (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {previewGl.map((g) => (
                <TableRow key={g.seq} className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
                  <TableCell className="py-1.5 px-2 text-center font-mono">{g.seq}</TableCell>
                  <TableCell className="py-1.5 px-2 font-mono font-semibold">{g.account_code}</TableCell>
                  <TableCell className="py-1.5 px-2">{g.narration}</TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono">
                    {g.dcr === "D" ? formatCurrency(g.amount) : ""}
                  </TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono">
                    {g.dcr === "C" ? formatCurrency(g.amount) : ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Summary Strip */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs">
        <div className="text-slate-600 dark:text-slate-300">
          จำนวนเงินตัวอักษร: <span className="font-semibold text-slate-900 dark:text-white">{thaiBahtText(formData.amount || 0)}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-500">รวมเงินรับสุทธิ</span>
          <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(formData.amount || 0)} บาท
          </span>
        </div>
      </div>
    </div>
  )
}
