"use client"

import React, { useState, useEffect, useCallback } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
  Printer,
  Receipt,
  Building2,
  Calendar,
  Layers,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Coins,
  BookOpen,
  ArrowRight,
  TrendingUp,
  Scale,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"

// ─────────────────────────────────────────────────────────────────────────────
// 1. Universal GL Journal Voucher Modal with Isolated Iframe Print Engine
// ─────────────────────────────────────────────────────────────────────────────
export interface GLJournalVoucherModalProps {
  open?: boolean
  isOpen?: boolean
  onOpenChange?: (open: boolean) => void
  onClose?: () => void
  voucherData?: any
  docCode?: string
  docNo?: number
  programCode?: string
}

export function GLJournalVoucherModal({
  open,
  isOpen,
  onOpenChange,
  onClose,
  voucherData,
  docCode: propDocCode,
  docNo: propDocNo,
  programCode = "GLR210",
}: GLJournalVoucherModalProps) {
  const [loading, setLoading] = useState(false)
  const [details, setDetails] = useState<any>(null)

  const isModalOpen = open ?? isOpen ?? false
  const handleClose = (val: boolean) => {
    if (onOpenChange) onOpenChange(val)
    if (!val && onClose) onClose()
  }

  const docNo = propDocNo || voucherData?.doc_no || voucherData?.DNOGT1 || voucherData?.DNOGMM || 0
  const docCode = propDocCode || voucherData?.doc_code || voucherData?.DCDGT1 || voucherData?.DCDGMM || "JV"

  const fetchVoucher = useCallback(async () => {
    if (!docNo) return
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/gl/vouchers/${encodeURIComponent(docCode)}/${docNo}`)
      if (res.ok) {
        const json = await res.json()
        setDetails(json)
      } else {
        // Fallback to basic row data
        setDetails({
          doc_no: docNo,
          doc_code: docCode,
          doc_date_formatted: voucherData?.doc_date_formatted || "-",
          company_code: voucherData?.company_code || "99",
          company_name: "บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)",
          branch_code: voucherData?.branch_code || "00",
          batch_no: voucherData?.batch_no || 0,
          prefix_code: voucherData?.prefix_code || "0000",
          narration: voucherData?.narration || "-",
          total_debit: Number(voucherData?.amount || 0),
          total_credit: Number(voucherData?.amount || 0),
          difference: 0,
          is_balanced: true,
          lines: [
            {
              seq_no: 1,
              account_code: voucherData?.account_code || "-",
              account_name: voucherData?.account_name || voucherData?.narration || "-",
              prefix_code: voucherData?.prefix_code || "0000",
              narration: voucherData?.narration || "-",
              debit: voucherData?.debit_credit === "D" ? Number(voucherData?.amount || 0) : 0,
              credit: voucherData?.debit_credit === "C" ? Number(voucherData?.amount || 0) : 0,
            }
          ]
        })
      }
    } catch (err) {
      console.error("Error fetching voucher details:", err)
    } finally {
      setLoading(false)
    }
  }, [docNo, docCode, voucherData])

  useEffect(() => {
    if (open && docNo) {
      fetchVoucher()
    } else {
      setDetails(null)
    }
  }, [open, docNo, fetchVoucher])

  if (!voucherData) return null

  const voucher = details || voucherData
  const lines = details?.lines || []
  const totDr = details?.total_debit ?? Number(voucherData.amount || 0)
  const totCr = details?.total_credit ?? Number(voucherData.amount || 0)
  const diff = details?.difference ?? 0
  const isBalanced = details?.is_balanced ?? true

  const docTypeName = 
    docCode === "JV" ? "ใบสำคัญรายวันทั่วไป (Journal Voucher)" :
    docCode === "PV" ? "ใบสำคัญจ่าย (Payment Voucher)" :
    docCode === "RV" ? "ใบสำคัญรับ (Receipt Voucher)" :
    docCode.startsWith("C") ? "ใบสำคัญเงินสดย่อย / ปรับปรุง (Petty Cash/Adj)" :
    docCode.startsWith("A") ? "ใบสำคัญตั้งเจ้าหนี้ / ค่าใช้จ่าย (Accrual Voucher)" :
    `ใบสำคัญลงบัญชีประเภท ${docCode}`

  // Print Engine using Isolated Hidden Iframe
  const handlePrint = () => {
    const printId = "gl-voucher-print-iframe"
    let iframe = document.getElementById(printId) as HTMLIFrameElement
    if (!iframe) {
      iframe = document.createElement("iframe")
      iframe.id = printId
      iframe.style.position = "fixed"
      iframe.style.right = "0"
      iframe.style.bottom = "0"
      iframe.style.width = "0"
      iframe.style.height = "0"
      iframe.style.border = "none"
      document.body.appendChild(iframe)
    }

    const doc = iframe.contentWindow?.document
    if (!doc) return

    const linesHtml = lines.map((l: any, idx: number) => `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td style="font-family: monospace; font-weight: bold; text-align: center;">${l.account_code || "-"}</td>
        <td><strong>${l.account_name || "-"}</strong><br/><small style="color: #555;">${l.narration || ""}</small></td>
        <td style="font-family: monospace; text-align: center;">${l.prefix_code || "0000"}</td>
        <td style="font-family: monospace; text-align: right; font-weight: bold;">${l.debit > 0 ? formatCurrency(l.debit) : "-"}</td>
        <td style="font-family: monospace; text-align: right; font-weight: bold;">${l.credit > 0 ? formatCurrency(l.credit) : "-"}</td>
      </tr>
    `).join("")

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${docTypeName} - ${docNo}</title>
          <style>
            @page { size: A4 portrait; margin: 12mm 15mm 15mm 15mm; }
            body { font-family: 'Sarabun', 'Cordia New', sans-serif; font-size: 13px; color: #111; margin: 0; padding: 0; line-height: 1.4; }
            .header { text-align: center; border-bottom: 2px solid #222; padding-bottom: 8px; margin-bottom: 12px; }
            .company { font-size: 16px; font-weight: bold; }
            .title { font-size: 18px; font-weight: bold; margin: 4px 0; color: #1e3a8a; }
            .meta { font-size: 11px; color: #444; display: flex; justify-content: space-between; margin-bottom: 8px; }
            .meta-box { border: 1px solid #ccc; background: #f8fafc; padding: 8px 12px; border-radius: 4px; margin-bottom: 12px; font-size: 12px; }
            .grid { width: 100%; border-collapse: collapse; margin-top: 8px; }
            .grid th, .grid td { border: 1px solid #ccc; padding: 6px 8px; font-size: 12px; }
            .grid th { background-color: #f1f5f9; font-weight: bold; text-align: center; }
            .total-row { background-color: #e2e8f0; font-weight: bold; font-size: 13px; }
            .baht-box { margin-top: 10px; border: 1px dashed #64748b; padding: 8px 12px; font-size: 13px; background: #fdfdfd; }
            .sign-grid { width: 100%; margin-top: 35px; border-collapse: collapse; }
            .sign-grid td { width: 25%; text-align: center; font-size: 11px; padding: 5px; vertical-align: top; }
            .sign-line { border-bottom: 1px dotted #555; width: 85%; margin: 40px auto 6px auto; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="company">บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</div>
            <div class="title">${docTypeName}</div>
            <div class="meta">
              <span>รหัสโปรแกรมพิมพ์: ${programCode} (AS/400 G/L Standard)</span>
              <span>วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")} ${new Date().toLocaleTimeString("th-TH")}</span>
            </div>
          </div>

          <div class="meta-box">
            <table style="width: 100%; border: none;">
              <tr>
                <td style="width: 50%;"><strong>เลขที่ใบสำคัญ:</strong> <span style="font-family: monospace; font-size: 14px; font-weight: bold; color: #b91c1c;">${voucher.doc_no}</span></td>
                <td style="width: 50%; text-align: right;"><strong>วันที่เอกสาร:</strong> ${voucher.doc_date_formatted || "-"}</td>
              </tr>
              <tr>
                <td><strong>ประเภทเอกสาร:</strong> ${voucher.doc_code} (${docTypeName})</td>
                <td style="text-align: right;"><strong>Batch No:</strong> ${voucher.batch_no || "0"} | <strong>Prefix:</strong> ${voucher.prefix_code || "0000"}</td>
              </tr>
              <tr>
                <td colspan="2" style="padding-top: 4px;"><strong>คำอธิบายรายการ:</strong> ${voucher.narration || "-"}</td>
              </tr>
            </table>
          </div>

          <table class="grid">
            <thead>
              <tr>
                <th style="width: 35px;">#</th>
                <th style="width: 120px;">รหัสบัญชี</th>
                <th>ชื่อบัญชี / รายละเอียดการลงบัญชี</th>
                <th style="width: 65px;">แผนก</th>
                <th style="width: 120px;">เดบิต (Dr)</th>
                <th style="width: 120px;">เครดิต (Cr)</th>
              </tr>
            </thead>
            <tbody>
              ${linesHtml}
              <tr class="total-row">
                <td colspan="4" style="text-align: right; padding-right: 12px;">รวมจำนวนเงินทั้งสิ้น (Total):</td>
                <td style="text-align: right; font-family: monospace; font-size: 13px;">${formatCurrency(totDr)}</td>
                <td style="text-align: right; font-family: monospace; font-size: 13px;">${formatCurrency(totCr)}</td>
              </tr>
            </tbody>
          </table>

          <div class="baht-box">
            <strong>จำนวนเงินตัวอักษร:</strong> ${thaiBahtText(totDr)}
            ${!isBalanced ? `<span style="color: red; margin-left: 20px;">⚠️ ผลต่างไม่สมดุล: ${formatCurrency(diff)} บาท</span>` : `<span style="color: green; margin-left: 20px;">✓ ยอดเดบิตและเครดิตสมดุลถูกต้อง</span>`}
          </div>

          <table class="sign-grid">
            <tr>
              <td>
                <div class="sign-line"></div>
                ผู้จัดทำ (Prepared By)<br/>
                วันที่ ...../...../.....
              </td>
              <td>
                <div class="sign-line"></div>
                ผู้ตรวจสอบ (Checked By)<br/>
                วันที่ ...../...../.....
              </td>
              <td>
                <div class="sign-line"></div>
                สมุห์บัญชี (Accountant)<br/>
                วันที่ ...../...../.....
              </td>
              <td>
                <div class="sign-line"></div>
                ผู้อนุมัติ (Approved By)<br/>
                วันที่ ...../...../.....
              </td>
            </tr>
          </table>
        </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }, 400)
  }

  return (
    <Dialog open={isModalOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background border border-border shadow-2xl">
        {/* Header */}
        <DialogHeader className="p-4 border-b border-border bg-muted/40 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
                  <span>{docTypeName}</span>
                  <Badge variant="outline" className="font-mono text-xs bg-background">
                    {docCode}
                  </Badge>
                  <span className="font-mono text-base font-bold text-red-700 dark:text-red-400">
                    #{voucher.doc_no}
                  </span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  บริษัท: <span className="font-semibold text-foreground">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</span>
                  {" • "}โปรแกรม: {programCode}
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="default"
                size="sm"
                onClick={handlePrint}
                className="h-8 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs px-3 shadow"
              >
                <Printer className="h-3.5 w-3.5" />
                พิมพ์ใบสำคัญ (Print)
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Voucher Meta Info Bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3 bg-muted/20 border-b border-border/80 text-xs shrink-0">
          <div>
            <div className="text-[11px] text-muted-foreground">วันที่เอกสาร:</div>
            <div className="font-mono font-bold text-foreground mt-0.5 flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
              {voucher.doc_date_formatted || "-"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">รหัสชุด (Batch) / แผนก:</div>
            <div className="font-mono font-semibold text-foreground mt-0.5 flex items-center gap-1">
              <Layers className="h-3.5 w-3.5 text-muted-foreground" />
              Batch: {voucher.batch_no || "0"} | Pfx: {voucher.prefix_code || "0000"}
            </div>
          </div>
          <div className="col-span-2">
            <div className="text-[11px] text-muted-foreground">คำอธิบายรายการ (Narration):</div>
            <div className="font-medium text-foreground truncate mt-0.5" title={voucher.narration}>
              {voucher.narration || "-"}
            </div>
          </div>
        </div>

        {/* Lines Table */}
        <div className="flex-1 overflow-auto p-4 min-h-[220px]">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-48 gap-2 text-xs text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
              <span>กำลังดึงรายละเอียดรายการลงบัญชี...</span>
            </div>
          ) : (
            <div className="border border-border rounded-md overflow-hidden bg-card">
              <Table>
                <TableHeader className="bg-muted/70">
                  <TableRow className="h-8 border-b border-border">
                    <TableHead className="w-10 text-center font-mono text-[11px]">#</TableHead>
                    <TableHead className="w-32 font-mono text-[11px] font-semibold">รหัสบัญชี</TableHead>
                    <TableHead className="text-[11px] font-semibold">ชื่อบัญชี / รายละเอียด</TableHead>
                    <TableHead className="w-16 text-center font-mono text-[11px]">แผนก</TableHead>
                    <TableHead className="w-32 text-right font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      เดบิต (Dr)
                    </TableHead>
                    <TableHead className="w-32 text-right font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                      เครดิต (Cr)
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                        ไม่พบรายการย่อยในใบสำคัญนี้
                      </TableCell>
                    </TableRow>
                  ) : (
                    lines.map((line: any, idx: number) => (
                      <TableRow key={idx} className="h-9 hover:bg-muted/40 border-b border-border/50 text-xs">
                        <TableCell className="text-center font-mono text-[11px] text-muted-foreground py-1">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-foreground py-1">
                          {line.account_code || "-"}
                        </TableCell>
                        <TableCell className="py-1">
                          <div className="font-medium text-foreground">{line.account_name || "-"}</div>
                          {line.narration && line.narration !== voucher.narration && (
                            <div className="text-[11px] text-muted-foreground">{line.narration}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {line.prefix_code || "0000"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-600 py-1">
                          {line.debit > 0 ? formatCurrency(line.debit) : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-indigo-600 py-1">
                          {line.credit > 0 ? formatCurrency(line.credit) : "-"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Totals & Balancing Footer */}
        <div className="p-4 border-t border-border bg-muted/40 shrink-0">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5 text-muted-foreground" />
                <span>จำนวนเงินตัวอักษร:</span>
                <span className="font-medium text-foreground">{thaiBahtText(totDr)}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                {isBalanced ? (
                  <Badge variant="outline" className="text-emerald-700 bg-emerald-500/10 border-emerald-500/30 text-[11px] gap-1 py-0.5">
                    <CheckCircle2 className="h-3 w-3" /> ยอดดุลเดบิต-เครดิตสมดุล (Balanced)
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-red-700 bg-red-500/10 border-red-500/30 text-[11px] gap-1 py-0.5">
                    <AlertCircle className="h-3 w-3" /> ผลต่างไม่สมดุล: {formatCurrency(diff)} บาท
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-center gap-6 bg-card border border-border px-4 py-2 rounded-md shadow-sm">
              <div className="text-right">
                <div className="text-[10px] text-muted-foreground font-semibold">รวมเดบิต (DR)</div>
                <div className="font-mono text-sm font-bold text-emerald-600">{formatCurrency(totDr)}</div>
              </div>
              <div className="text-right border-l border-border pl-6">
                <div className="text-[10px] text-muted-foreground font-semibold">รวมเครดิต (CR)</div>
                <div className="font-mono text-sm font-bold text-indigo-600">{formatCurrency(totCr)}</div>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Universal GL Account Detail Modal (Card & 12-Month Balances)
// ─────────────────────────────────────────────────────────────────────────────
export interface GLAccountDetailModalProps {
  open?: boolean
  isOpen?: boolean
  onOpenChange?: (open: boolean) => void
  onClose?: () => void
  accountData?: any
  accountCode?: string | null
  companyCode?: string
  programCode?: string
}

export function GLAccountDetailModal({
  open,
  isOpen,
  onOpenChange,
  onClose,
  accountData,
  accountCode: propAccountCode,
  companyCode = "99",
  programCode = "GLR130",
}: GLAccountDetailModalProps) {
  const [loading, setLoading] = useState(false)
  const [detail, setDetail] = useState<any>(null)

  const isModalOpen = open ?? isOpen ?? false
  const handleClose = (val: boolean) => {
    if (onOpenChange) onOpenChange(val)
    if (!val && onClose) onClose()
  }

  const accountCode = propAccountCode || accountData?.account_code || accountData?.full_account_code || "-"

  const fetchDetail = useCallback(async () => {
    if (!accountCode || accountCode === "-") return
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/gl/accounts/${encodeURIComponent(accountCode)}/detail?company_code=${companyCode}`)
      if (res.ok) {
        const json = await res.json()
        setDetail(json)
      } else {
        // Fallback
        setDetail({
          account_code: accountCode,
          thai_name: accountData?.account_name || accountData?.display_name || accountData?.thai_name || "-",
          eng_name: accountData?.eng_name || "-",
          account_type: accountData?.account_type || "A",
          beginning_balance: Number(accountData?.brought_forward || accountData?.beginning_balance || 0),
          ytd_debit: Number(accountData?.debit_amount || 0),
          ytd_credit: Number(accountData?.credit_amount || 0),
          ending_balance: Number(accountData?.balance_amount || accountData?.ending_balance || 0),
          monthly_turnover: [],
          recent_transactions: [],
        })
      }
    } catch (err) {
      console.error("Error fetching account detail:", err)
    } finally {
      setLoading(false)
    }
  }, [accountCode, accountData])

  useEffect(() => {
    if (open && accountCode && accountCode !== "-") {
      fetchDetail()
    } else {
      setDetail(null)
    }
  }, [open, accountCode, fetchDetail])

  if (!accountData) return null

  const acc = detail || accountData
  const bfa = Number(acc.beginning_balance || acc.brought_forward || 0)
  const ytdDr = Number(acc.ytd_debit || acc.debit_amount || 0)
  const ytdCr = Number(acc.ytd_credit || acc.credit_amount || 0)
  const endBal = Number(acc.ending_balance || acc.balance_amount || (bfa + ytdDr - ytdCr))

  const typeName = 
    acc.account_type === "A" ? "1 — สินทรัพย์ (Assets)" :
    acc.account_type === "L" ? "2 — หนี้สิน (Liabilities)" :
    acc.account_type === "Q" ? "3 — ส่วนของผู้ถือหุ้น (Equity)" :
    acc.account_type === "R" ? "4 — รายได้ (Revenues)" :
    acc.account_type === "E" ? "5 — ค่าใช้จ่าย (Expenses)" :
    acc.account_type

  // Handle Print Account Card
  const handlePrint = () => {
    const printId = "gl-account-print-iframe"
    let iframe = document.getElementById(printId) as HTMLIFrameElement
    if (!iframe) {
      iframe = document.createElement("iframe")
      iframe.id = printId
      iframe.style.position = "fixed"
      iframe.style.right = "0"
      iframe.style.bottom = "0"
      iframe.style.width = "0"
      iframe.style.height = "0"
      iframe.style.border = "none"
      document.body.appendChild(iframe)
    }

    const doc = iframe.contentWindow?.document
    if (!doc) return

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>การ์ดบัญชีแยกประเภท - ${accountCode}</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: 'Sarabun', 'Cordia New', sans-serif; font-size: 13px; color: #111; margin: 0; padding: 0; line-height: 1.4; }
            .header { text-align: center; border-bottom: 2px solid #222; padding-bottom: 8px; margin-bottom: 12px; }
            .company { font-size: 16px; font-weight: bold; }
            .title { font-size: 18px; font-weight: bold; margin: 4px 0; color: #1e3a8a; }
            .meta { font-size: 11px; color: #444; display: flex; justify-content: space-between; margin-bottom: 8px; }
            .box { border: 1px solid #ccc; background: #f8fafc; padding: 10px; border-radius: 4px; margin-bottom: 12px; }
            .grid { width: 100%; border-collapse: collapse; margin-top: 8px; }
            .grid th, .grid td { border: 1px solid #ccc; padding: 6px 8px; font-size: 12px; }
            .grid th { background-color: #f1f5f9; font-weight: bold; text-align: center; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="company">บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</div>
            <div class="title">การ์ดสรุปบัญชีแยกประเภท (General Ledger Account Card)</div>
            <div class="meta">
              <span>รหัสบัญชี: ${accountCode}</span>
              <span>วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")}</span>
            </div>
          </div>

          <div class="box">
            <p><strong>ชื่อบัญชี (ไทย):</strong> ${acc.thai_name || acc.display_name || "-"}</p>
            <p><strong>ชื่อบัญชี (English):</strong> ${acc.eng_name || "-"}</p>
            <p><strong>หมวดบัญชี:</strong> ${typeName}</p>
            <table style="width: 100%; margin-top: 10px; border-top: 1px solid #ddd; padding-top: 6px;">
              <tr>
                <td><strong>ยอดยกมา:</strong> ${formatCurrency(bfa)}</td>
                <td><strong>ยอดเดบิตสะสม:</strong> ${formatCurrency(ytdDr)}</td>
                <td><strong>ยอดเครดิตสะสม:</strong> ${formatCurrency(ytdCr)}</td>
                <td><strong>ยอดคงเหลือ:</strong> ${formatCurrency(endBal)}</td>
              </tr>
            </table>
          </div>
        </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }, 400)
  }

  return (
    <Dialog open={isModalOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-background border border-border shadow-2xl">
        {/* Header */}
        <DialogHeader className="p-4 border-b border-border bg-muted/40 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
                  <span>รายละเอียดผังบัญชี</span>
                  <span className="font-mono text-base font-bold text-red-700 dark:text-red-400">
                    {accountCode}
                  </span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  {acc.thai_name || acc.display_name || "-"} {acc.eng_name ? `(${acc.eng_name})` : ""}
                </DialogDescription>
              </div>
            </div>

            <Button
              variant="default"
              size="sm"
              onClick={handlePrint}
              className="h-8 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs px-3 shadow"
            >
              <Printer className="h-3.5 w-3.5" />
              พิมพ์การ์ดบัญชี (Print)
            </Button>
          </div>
        </DialogHeader>

        {/* 4 Financial Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-muted/20 border-b border-border shrink-0">
          <div className="p-3 bg-card border border-border rounded-md shadow-sm">
            <div className="text-[11px] text-muted-foreground font-medium">ยอดยกมา (B/F)</div>
            <div className="font-mono text-sm font-bold text-foreground mt-1">{formatCurrency(bfa)}</div>
          </div>
          <div className="p-3 bg-card border border-border rounded-md shadow-sm">
            <div className="text-[11px] text-emerald-600 font-medium">เดบิตสะสม (YTD Dr)</div>
            <div className="font-mono text-sm font-bold text-emerald-600 mt-1">{formatCurrency(ytdDr)}</div>
          </div>
          <div className="p-3 bg-card border border-border rounded-md shadow-sm">
            <div className="text-[11px] text-indigo-600 font-medium">เครดิตสะสม (YTD Cr)</div>
            <div className="font-mono text-sm font-bold text-indigo-600 mt-1">{formatCurrency(ytdCr)}</div>
          </div>
          <div className="p-3 bg-card border border-border rounded-md shadow-sm">
            <div className="text-[11px] text-muted-foreground font-medium">คงเหลือปลายงวด</div>
            <div className="font-mono text-sm font-bold text-foreground mt-1">{formatCurrency(endBal)}</div>
          </div>
        </div>

        {/* 12-Month Turnover breakdown or Recent Tx */}
        <div className="flex-1 overflow-auto p-4">
          <div className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            <span>ยอดเคลื่อนไหว 12 งวดบัญชี (Monthly Movements from GSKTYY):</span>
          </div>

          <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-4">
            {(acc.monthly_turnover || []).length > 0 ? (
              acc.monthly_turnover.map((m: any) => (
                <div key={m.period} className="p-2 border border-border rounded bg-muted/30 text-center">
                  <div className="text-[10px] text-muted-foreground">งวดที่ {m.period}</div>
                  <div className="font-mono text-xs font-bold text-foreground mt-0.5">
                    {formatCurrency(m.amount)}
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-full py-4 text-center text-xs text-muted-foreground">
                ไม่มียอดเคลื่อนไหวรายงวดที่บันทึกไว้ใน GSKTYY
              </div>
            )}
          </div>

          {acc.recent_transactions && acc.recent_transactions.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                <Receipt className="h-4 w-4 text-emerald-600" />
                <span>รายการเคลื่อนไหวรายวันล่าสุด:</span>
              </div>
              <div className="border border-border rounded overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/70">
                    <TableRow className="h-7 text-[11px]">
                      <TableHead className="w-20 text-center">วันที่</TableHead>
                      <TableHead className="w-16 text-center">ประเภท</TableHead>
                      <TableHead className="w-20 text-center font-mono">เลขที่</TableHead>
                      <TableHead>คำอธิบาย</TableHead>
                      <TableHead className="w-12 text-center">Dr/Cr</TableHead>
                      <TableHead className="w-28 text-right font-mono">จำนวนเงิน</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {acc.recent_transactions.map((tx: any, idx: number) => (
                      <TableRow key={idx} className="h-7 text-xs border-b border-border/50">
                        <TableCell className="text-center font-mono text-[11px] py-0.5">{tx.doc_date_formatted}</TableCell>
                        <TableCell className="text-center py-0.5"><Badge variant="outline" className="text-[9px]">{tx.doc_code}</Badge></TableCell>
                        <TableCell className="text-center font-mono font-bold text-red-700 py-0.5">{tx.doc_no}</TableCell>
                        <TableCell className="truncate max-w-xs py-0.5">{tx.narration}</TableCell>
                        <TableCell className="text-center py-0.5 font-bold font-mono">{tx.debit_credit}</TableCell>
                        <TableCell className="text-right font-mono font-bold py-0.5">{formatCurrency(tx.amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
