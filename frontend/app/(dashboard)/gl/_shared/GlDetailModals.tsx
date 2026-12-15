"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Printer,
  Receipt,
  RefreshCw,
  TrendingUp,
} from "lucide-react"
import { cn, formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import {
  extractApiError,
  fetchGlCompanies,
  formatGlAccountCode,
  formatGlPrefix,
  GL_API_BASE,
} from "./glUtils"

export interface GlVoucherDetailModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  docCode?: string
  docNo?: number | string
  companyCode?: string
  branchCode?: string
  year?: string | number
}

interface VoucherLine {
  seq_no?: number
  prefix_code?: string
  account_code?: string
  account_name?: string
  thai_name?: string
  narration?: string
  cheque_no?: string
  debit?: number
  credit?: number
  debit_credit?: string
  amount?: number
}

interface VoucherDetailData {
  doc_code: string
  doc_no: number | string
  doc_no_formatted?: string
  doc_date_formatted?: string
  company_code?: string
  company_name?: string
  branch_code?: string
  branch_name?: string
  batch_no?: number | string
  prefix_code?: string
  narration?: string
  total_debit: number
  total_credit: number
  difference?: number
  is_balanced?: boolean
  user_id?: string
  lines: VoucherLine[]
}

function getThaiDocTypeLabel(docCode: string): string {
  const code = String(docCode || "").trim().toUpperCase()
  if (!code) return "ใบสำคัญลงบัญชี"
  if (code === "JV" || code.startsWith("4")) return "ใบสำคัญทั่วไป"
  if (code === "PV" || code.startsWith("2")) return "ใบสำคัญจ่าย"
  if (code === "RV" || code.startsWith("1")) return "ใบสำคัญรับ"
  return `ใบสำคัญลงบัญชี (${code})`
}

export function GlVoucherDetailModal({
  open,
  onOpenChange,
  docCode,
  docNo,
  companyCode,
  branchCode,
  year,
}: GlVoucherDetailModalProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<VoucherDetailData | null>(null)

  const loadVoucher = useCallback(async () => {
    const cleanNo = String(docNo ?? "").replace(/\D/g, "")
    if (!open || !cleanNo) return
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams()
      if (companyCode) qs.set("company_code", String(companyCode))
      if (branchCode) qs.set("branch_code", String(branchCode))
      if (year !== undefined && year !== "") qs.set("year", String(year))
      const cleanCode = String(docCode ?? "").trim().toUpperCase()
      const path = cleanCode
        ? `${GL_API_BASE}/vouchers/${encodeURIComponent(cleanCode)}/${encodeURIComponent(cleanNo)}`
        : `${GL_API_BASE}/vouchers/${encodeURIComponent(cleanNo)}`
      const url = qs.toString() ? `${path}?${qs.toString()}` : path
      const res = await fetch(url)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่พบรายละเอียดใบสำคัญที่ต้องการ"))
      }
      let resolvedCompanyName = String(json.company_name || "").trim()
      if (!resolvedCompanyName || resolvedCompanyName === String(json.company_code || "")) {
        const cmps = await fetchGlCompanies()
        const matched = cmps.find((c) => c.code === String(json.company_code || companyCode || "99"))
        if (matched) resolvedCompanyName = matched.name
      }
      setData({
        doc_code: String(json.doc_code || cleanCode || ""),
        doc_no: json.doc_no ?? cleanNo,
        doc_no_formatted: json.doc_no_formatted || formatDocNo(json.doc_no ?? cleanNo),
        doc_date_formatted: json.doc_date_formatted || "-",
        company_code: String(json.company_code || companyCode || "99"),
        company_name: resolvedCompanyName || `บริษัท ${json.company_code || companyCode || "99"}`,
        branch_code: String(json.branch_code || branchCode || "00"),
        branch_name: String(json.branch_name || "").trim(),
        batch_no: json.batch_no ?? 0,
        prefix_code: String(json.prefix_code || ""),
        narration: String(json.narration || ""),
        total_debit: Number(json.total_debit || 0),
        total_credit: Number(json.total_credit || 0),
        difference: Number(json.difference || 0),
        is_balanced: json.is_balanced ?? Math.abs(Number(json.total_debit || 0) - Number(json.total_credit || 0)) < 0.005,
        user_id: String(json.user_id || ""),
        lines: Array.isArray(json.lines) ? json.lines : [],
      })
    } catch (err) {
      setError(extractApiError(err, "ไม่สามารถดึงรายละเอียดใบสำคัญได้"))
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [open, docCode, docNo, companyCode, branchCode, year])

  useEffect(() => {
    if (open) {
      loadVoucher()
    } else {
      setData(null)
      setError(null)
    }
  }, [open, loadVoucher])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  const docNoDisplay = data?.doc_no_formatted || formatDocNo(docNo) || "-"
  const titleDocCode = data?.doc_code || String(docCode || "").trim().toUpperCase()
  const lines = data?.lines || []
  const totDr = data?.total_debit ?? 0
  const totCr = data?.total_credit ?? 0
  const diff = data?.difference ?? Math.abs(totDr - totCr)
  const isBalanced = data?.is_balanced ?? diff < 0.005

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-4xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="shrink-0 px-4 py-3 border-b bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>{getThaiDocTypeLabel(titleDocCode)}</span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    {titleDocCode ? `${titleDocCode}-${docNoDisplay}` : docNoDisplay}
                  </span>
                </DialogTitle>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {data?.company_name || `บริษัท ${companyCode || "99"}`}
                  {data?.branch_code
                    ? ` · สาขา ${data.branch_code}${data.branch_name ? ` — ${data.branch_name}` : ""}`
                    : ""}
                </p>
              </div>
            </div>
            {data && (
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px] font-semibold px-2 py-0 h-5",
                  isBalanced
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300"
                )}
              >
                {isBalanced ? (
                  <CheckCircle2 className="w-3 h-3 mr-1" />
                ) : (
                  <AlertCircle className="w-3 h-3 mr-1" />
                )}
                {isBalanced ? "ยอดสมดุล" : `ผลต่าง ${formatCurrency(diff)}`}
              </Badge>
            )}
          </div>
        </DialogHeader>

        {error && (
          <div className="shrink-0 mx-4 mt-3 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="shrink-0 px-4 py-2 border-b bg-white dark:bg-background grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          <div>
            <span className="text-slate-500">วันที่เอกสาร: </span>
            <span className="font-mono font-semibold">{data?.doc_date_formatted || "-"}</span>
          </div>
          <div>
            <span className="text-slate-500">เลขที่ชุดเอกสาร: </span>
            <span className="font-mono font-semibold">{data?.batch_no || "-"}</span>
          </div>
          <div>
            <span className="text-slate-500">จำนวนรายการ: </span>
            <span className="font-mono font-semibold">{lines.length.toLocaleString("th-TH")} รายการ</span>
          </div>
          <div>
            <span className="text-slate-500">ผู้บันทึก: </span>
            <span className="font-mono font-semibold">{data?.user_id || "-"}</span>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white dark:bg-background">
          <Table containerClassName="flex-1 min-h-0 overflow-auto">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="h-8 border-b">
                <TableHead className="w-12 text-center text-xs font-semibold">ลำดับ</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold">หน่วยงาน</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold">รหัสบัญชี</TableHead>
                <TableHead className="min-w-[200px] text-xs font-semibold">ชื่อบัญชี / คำอธิบายรายการ</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold">เลขที่เช็ค</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold">เดบิต</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold">เครดิต</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-44 text-center text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2 text-emerald-600" />
                    กำลังโหลดรายละเอียดใบสำคัญ...
                  </TableCell>
                </TableRow>
              ) : lines.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-44 text-center text-xs text-slate-400">
                    ไม่พบรายการลงบัญชีในใบสำคัญนี้
                  </TableCell>
                </TableRow>
              ) : (
                lines.map((ln, idx) => {
                  const dr = Number(ln.debit ?? (ln.debit_credit === "D" ? ln.amount : 0) ?? 0)
                  const cr = Number(ln.credit ?? (ln.debit_credit === "C" ? ln.amount : 0) ?? 0)
                  const accLabel = ln.account_name || ln.thai_name || ""
                  return (
                    <TableRow key={`${ln.seq_no ?? idx}-${idx}`} className="h-8 text-xs border-b">
                      <TableCell className="text-center font-mono text-slate-500 py-1">
                        {ln.seq_no || idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">
                        {formatGlPrefix(ln.prefix_code || "") || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                        {formatGlAccountCode(ln.account_code || "") || ln.account_code || "-"}
                      </TableCell>
                      <TableCell className="py-1">
                        {accLabel && <div className="font-semibold text-slate-900 dark:text-slate-100">{accLabel}</div>}
                        {ln.narration && <div className="text-[11px] text-slate-500">{ln.narration}</div>}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">{ln.cheque_no || "-"}</TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1">
                        {dr > 0 ? formatCurrency(dr) : ""}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1">
                        {cr > 0 ? formatCurrency(cr) : ""}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className="shrink-0 px-4 py-2 border-t bg-slate-50/70 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-slate-600 dark:text-slate-400 truncate max-w-[55%]">
            ตัวอักษร: <strong className="text-slate-900 dark:text-slate-100">{thaiBahtText(Math.max(totDr, totCr))}</strong>
          </div>
          <div className="flex items-center gap-4 font-mono font-bold">
            <span>รวมเดบิต: <span className="text-emerald-700 dark:text-emerald-400">{formatCurrency(totDr)}</span></span>
            <span>รวมเครดิต: <span className="text-rose-700 dark:text-rose-400">{formatCurrency(totCr)}</span></span>
          </div>
        </div>

        <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            disabled={!data || lines.length === 0}
            onClick={() => printElement("gl-voucher-detail-print-area", `ใบสำคัญลงบัญชี ${titleDocCode}-${docNoDisplay}`)}
            className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์ใบสำคัญ
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-7 px-3 text-xs"
          >
            ปิด (F12)
          </Button>
        </DialogFooter>

        {/* Hidden Isolated Print Template */}
        <div className="hidden" aria-hidden="true">
          <div id="gl-voucher-detail-print-area" className="bg-white text-black p-4 text-xs">
            <div className="border-b-2 border-slate-900 pb-2 mb-3 flex justify-between items-start">
              <div>
                <div className="text-sm font-bold">{data?.company_name || `บริษัท ${companyCode || "99"}`}</div>
                <div className="text-xs">สาขา: {data?.branch_code || "00"}{data?.branch_name ? ` — ${data.branch_name}` : ""}</div>
              </div>
              <div className="text-center">
                <div className="text-base font-bold">{getThaiDocTypeLabel(titleDocCode)}</div>
              </div>
              <div className="text-right font-mono">
                <div>เลขที่เอกสาร: <strong>{titleDocCode ? `${titleDocCode}-${docNoDisplay}` : docNoDisplay}</strong></div>
                <div>วันที่: {data?.doc_date_formatted || "-"}</div>
              </div>
            </div>
            <table className="w-full border-collapse border border-slate-500 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-500 px-1.5 py-1 text-center w-10">ลำดับ</th>
                  <th className="border border-slate-500 px-1.5 py-1 text-center w-20">หน่วยงาน</th>
                  <th className="border border-slate-500 px-1.5 py-1 text-center w-24">รหัสบัญชี</th>
                  <th className="border border-slate-500 px-2 py-1 text-left">ชื่อบัญชี / คำอธิบายรายการ</th>
                  <th className="border border-slate-500 px-1.5 py-1 text-center w-20">เลขที่เช็ค</th>
                  <th className="border border-slate-500 px-2 py-1 text-right w-24">เดบิต</th>
                  <th className="border border-slate-500 px-2 py-1 text-right w-24">เครดิต</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((ln, idx) => {
                  const dr = Number(ln.debit ?? (ln.debit_credit === "D" ? ln.amount : 0) ?? 0)
                  const cr = Number(ln.credit ?? (ln.debit_credit === "C" ? ln.amount : 0) ?? 0)
                  return (
                    <tr key={`p-${idx}`}>
                      <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{ln.seq_no || idx + 1}</td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{formatGlPrefix(ln.prefix_code || "") || "-"}</td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{formatGlAccountCode(ln.account_code || "") || "-"}</td>
                      <td className="border border-slate-400 px-2 py-1">
                        <div className="font-semibold">{ln.account_name || ln.thai_name || ""}</div>
                        {ln.narration && <div>{ln.narration}</div>}
                      </td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{ln.cheque_no || "-"}</td>
                      <td className="border border-slate-400 px-2 py-1 text-right font-mono">{dr > 0 ? formatCurrency(dr) : ""}</td>
                      <td className="border border-slate-400 px-2 py-1 text-right font-mono">{cr > 0 ? formatCurrency(cr) : ""}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold">
                  <td colSpan={5} className="border border-slate-500 px-2 py-1 text-right">
                    รวมทั้งสิ้น ({thaiBahtText(Math.max(totDr, totCr))})
                  </td>
                  <td className="border border-slate-500 px-2 py-1 text-right font-mono">{formatCurrency(totDr)}</td>
                  <td className="border border-slate-500 px-2 py-1 text-right font-mono">{formatCurrency(totCr)}</td>
                </tr>
              </tfoot>
            </table>
            <div className="signature-container grid grid-cols-3 gap-4 mt-6 text-center text-[11px]">
              {["ผู้จัดทำ", "ผู้ตรวจสอบ", "ผู้อนุมัติ"].map((role) => (
                <div key={role} className="border border-slate-400 p-2 min-h-[60px] flex flex-col justify-between">
                  <div className="h-6 border-b border-dotted border-slate-500 mx-4" />
                  <div className="pt-1 font-semibold">{role}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export interface GlAccountDetailModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  accountCode?: string
  companyCode?: string
  year?: string | number
}

interface MonthlyTurnoverItem {
  period: number
  amount: number
}

interface RecentTransactionItem {
  doc_date_formatted?: string
  doc_code?: string
  doc_no?: number | string
  doc_no_formatted?: string
  narration?: string
  debit_credit?: string
  amount?: number
}

interface AccountDetailData {
  account_code: string
  company_code: string
  company_name: string
  thai_name: string
  eng_name: string
  account_type: string
  status_type: string
  beginning_balance: number
  ytd_debit: number
  ytd_credit: number
  ending_balance: number
  monthly_turnover: MonthlyTurnoverItem[]
  recent_transactions: RecentTransactionItem[]
}

function getThaiAccountGroupLabel(code: string, accountCode: string): string {
  const firstDigit = String(accountCode || "").replace(/[-\s]/g, "").slice(0, 1)
  if (firstDigit === "1" || code === "A") return "หมวด 1 — สินทรัพย์"
  if (firstDigit === "2" || code === "L") return "หมวด 2 — หนี้สิน"
  if (firstDigit === "3" || code === "Q") return "หมวด 3 — ส่วนของผู้ถือหุ้น"
  if (firstDigit === "4" || code === "R") return "หมวด 4 — รายได้"
  if (firstDigit === "5" || code === "E") return "หมวด 5 — ค่าใช้จ่าย"
  return "ผังบัญชี"
}

export function GlAccountDetailModal({
  open,
  onOpenChange,
  accountCode,
  companyCode = "99",
  year,
}: GlAccountDetailModalProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<AccountDetailData | null>(null)

  const loadAccount = useCallback(async () => {
    const cleanCode = String(accountCode || "").trim()
    if (!open || !cleanCode || cleanCode === "-") return
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode || "99" })
      if (year !== undefined && year !== "") qs.set("year", String(year))
      const res = await fetch(
        `${GL_API_BASE}/accounts/${encodeURIComponent(cleanCode)}/detail?${qs.toString()}`
      )
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่พบรายละเอียดรหัสบัญชีที่ต้องการ"))
      }
      let cmpName = String(json.company_name || "").trim()
      if (!cmpName) {
        const cmps = await fetchGlCompanies()
        const matched = cmps.find((c) => c.code === String(json.company_code || companyCode || "99"))
        if (matched) cmpName = matched.name
      }
      setData({
        account_code: String(json.account_code || cleanCode),
        company_code: String(json.company_code || companyCode || "99"),
        company_name: cmpName || `บริษัท ${json.company_code || companyCode || "99"}`,
        thai_name: String(json.thai_name || "").trim(),
        eng_name: String(json.eng_name || "").trim(),
        account_type: String(json.account_type || "").trim(),
        status_type: String(json.status_type || "").trim(),
        beginning_balance: Number(json.beginning_balance || 0),
        ytd_debit: Number(json.ytd_debit || 0),
        ytd_credit: Number(json.ytd_credit || 0),
        ending_balance: Number(json.ending_balance || 0),
        monthly_turnover: Array.isArray(json.monthly_turnover) ? json.monthly_turnover : [],
        recent_transactions: Array.isArray(json.recent_transactions) ? json.recent_transactions : [],
      })
    } catch (err) {
      setError(extractApiError(err, "ไม่สามารถดึงรายละเอียดบัญชีได้"))
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [open, accountCode, companyCode, year])

  useEffect(() => {
    if (open) {
      loadAccount()
    } else {
      setData(null)
      setError(null)
    }
  }, [open, loadAccount])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  const formattedCode = formatGlAccountCode(data?.account_code || accountCode || "") || accountCode || "-"
  const statementLabel =
    data?.status_type === "P" ? "งบกำไรขาดทุน" : data?.status_type === "B" ? "งบดุล" : "-"
  const groupLabel = getThaiAccountGroupLabel(data?.account_type || "", data?.account_code || accountCode || "")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-3xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="shrink-0 px-4 py-3 border-b bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>รายละเอียดผังบัญชี</span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">{formattedCode}</span>
                </DialogTitle>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {data?.thai_name || "-"}{data?.eng_name ? ` · ${data.eng_name}` : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge variant="outline" className="text-[11px] px-2 py-0 h-5">
                {groupLabel}
              </Badge>
              {statementLabel !== "-" && (
                <Badge variant="outline" className="text-[11px] px-2 py-0 h-5 border-emerald-300 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40">
                  {statementLabel}
                </Badge>
              )}
            </div>
          </div>
        </DialogHeader>

        {error && (
          <div className="shrink-0 mx-4 mt-3 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="shrink-0 grid grid-cols-2 md:grid-cols-4 gap-2.5 px-4 py-3 bg-slate-50/60 dark:bg-slate-900/40 border-b">
          <div className="p-2.5 bg-card border border-border rounded-md">
            <div className="text-[11px] text-slate-500">ยอดยกมาต้นปี</div>
            <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {formatCurrency(data?.beginning_balance || 0)}
            </div>
          </div>
          <div className="p-2.5 bg-card border border-border rounded-md">
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">ยอดเดบิตสะสม</div>
            <div className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatCurrency(data?.ytd_debit || 0)}
            </div>
          </div>
          <div className="p-2.5 bg-card border border-border rounded-md">
            <div className="text-[11px] text-rose-700 dark:text-rose-400">ยอดเครดิตสะสม</div>
            <div className="font-mono text-sm font-bold text-rose-700 dark:text-rose-400 mt-0.5">
              {formatCurrency(data?.ytd_credit || 0)}
            </div>
          </div>
          <div className="p-2.5 bg-card border border-border rounded-md">
            <div className="text-[11px] text-slate-500">ยอดคงเหลือปลายงวด</div>
            <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {formatCurrency(data?.ending_balance || 0)}
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-4 space-y-4 bg-white dark:bg-background">
          {loading ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              <RefreshCw className="w-4 h-4 animate-spin mr-2 text-emerald-600" />
              กำลังโหลดรายละเอียดบัญชี...
            </div>
          ) : (
            <>
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                  <span>สรุปยอดเคลื่อนไหวรายงวด (12 งวดบัญชี)</span>
                </div>
                {(data?.monthly_turnover || []).length > 0 ? (
                  <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                    {data!.monthly_turnover.map((m) => (
                      <div key={m.period} className="p-2 border border-border rounded bg-slate-50/60 dark:bg-slate-900/40 text-center">
                        <div className="text-[11px] text-slate-500">งวดที่ {m.period}</div>
                        <div className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                          {formatCurrency(m.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-4 text-center text-xs text-slate-400 border border-dashed rounded">
                    ไม่พบยอดเคลื่อนไหวรายงวดสำหรับปีบัญชีที่เลือก
                  </div>
                )}
              </div>

              {(data?.recent_transactions || []).length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                    <span>รายการเคลื่อนไหวล่าสุด</span>
                  </div>
                  <div className="border border-border rounded overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-800">
                        <TableRow className="h-7 text-[11px]">
                          <TableHead className="w-24 text-center">วันที่</TableHead>
                          <TableHead className="w-20 text-center">รหัสเอกสาร</TableHead>
                          <TableHead className="w-24 text-center">เลขที่เอกสาร</TableHead>
                          <TableHead>คำอธิบายรายการ</TableHead>
                          <TableHead className="w-16 text-center">ด้าน</TableHead>
                          <TableHead className="w-28 text-right">จำนวนเงิน</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data!.recent_transactions.map((tx, idx) => (
                          <TableRow key={idx} className="h-7 text-xs border-b">
                            <TableCell className="text-center font-mono py-1">{tx.doc_date_formatted || "-"}</TableCell>
                            <TableCell className="text-center font-mono py-1">{tx.doc_code || "-"}</TableCell>
                            <TableCell className="text-center font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1">
                              {tx.doc_no_formatted || formatDocNo(tx.doc_no) || "-"}
                            </TableCell>
                            <TableCell className="truncate max-w-xs py-1">{tx.narration || "-"}</TableCell>
                            <TableCell className="text-center py-1">
                              {tx.debit_credit === "D" ? "เดบิต" : tx.debit_credit === "C" ? "เครดิต" : "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono font-semibold py-1">
                              {formatCurrency(tx.amount || 0)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            disabled={!data}
            onClick={() => printElement("gl-account-detail-print-area", `การ์ดบัญชีแยกประเภท ${formattedCode}`)}
            className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์การ์ดบัญชี
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-7 px-3 text-xs"
          >
            ปิด (F12)
          </Button>
        </DialogFooter>

        {/* Hidden Isolated Print Template */}
        <div className="hidden" aria-hidden="true">
          <div id="gl-account-detail-print-area" className="bg-white text-black p-4 text-xs">
            <div className="border-b-2 border-slate-900 pb-2 mb-3 text-center">
              <div className="text-sm font-bold">{data?.company_name || `บริษัท ${companyCode}`}</div>
              <div className="text-base font-bold mt-0.5">การ์ดสรุปบัญชีแยกประเภท</div>
              <div className="flex justify-between text-[11px] mt-1 font-mono">
                <span>รหัสบัญชี: {formattedCode}</span>
                <span>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</span>
              </div>
            </div>
            <div className="border border-slate-400 p-2.5 mb-3 space-y-1">
              <div><strong>ชื่อบัญชี:</strong> {data?.thai_name || "-"}{data?.eng_name ? ` (${data.eng_name})` : ""}</div>
              <div><strong>หมวดบัญชี:</strong> {groupLabel} · <strong>ประเภทงบ:</strong> {statementLabel}</div>
              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-300 font-mono">
                <div>ยอดยกมา: <strong>{formatCurrency(data?.beginning_balance || 0)}</strong></div>
                <div>เดบิตสะสม: <strong>{formatCurrency(data?.ytd_debit || 0)}</strong></div>
                <div>เครดิตสะสม: <strong>{formatCurrency(data?.ytd_credit || 0)}</strong></div>
                <div>คงเหลือปลายงวด: <strong>{formatCurrency(data?.ending_balance || 0)}</strong></div>
              </div>
            </div>
            {(data?.monthly_turnover || []).length > 0 && (
              <table className="w-full border-collapse border border-slate-400 text-[11px] mb-3">
                <thead>
                  <tr className="bg-slate-100">
                    {data!.monthly_turnover.map((m) => (
                      <th key={m.period} className="border border-slate-400 px-1 py-1 text-center">งวด {m.period}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {data!.monthly_turnover.map((m) => (
                      <td key={m.period} className="border border-slate-400 px-1 py-1 text-right font-mono">
                        {formatCurrency(m.amount)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
