"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, ArrowLeft, Eye, FileText, CheckCircle2,
  ChevronLeft, ChevronRight, Building2, Calendar, DollarSign
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 15

interface VoucherDoc {
  voucher_no: number
  voucher_date: number
  voucher_date_formatted: string
  company_code: string
  dept_code: string
  payee_code: string
  payee_name: string
  bank_code: string
  bank_name: string
  cheque_no?: string
  total_amount: number
  total_tax: number
  net_amount: number
  remark?: string
  invoice_count: number
}

interface VoucherDetail {
  header: any
  payee: any
  invoices: any[]
  gl_entries: any[]
}

export default function APM190CPage() {
  const router = useRouter()
  const printRef = useRef<HTMLDivElement>(null)

  const [vouchers, setVouchers] = useState<VoucherDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // ── Detail & Print Preview Modal ──
  const [selectedVoucherNo, setSelectedVoucherNo] = useState<number | null>(null)
  const [voucherDetail, setVoucherDetail] = useState<VoucherDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [printModalOpen, setPrintModalOpen] = useState(false)

  // ── Fetch Documents ──
  const fetchDocuments = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm190c/documents?limit=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเอกสารใบอนุมัติได้")
      const data = await res.json()
      setVouchers(data.items || [])
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDocuments()
  }, [fetchDocuments])

  // ── View Voucher Detail ──
  const handleOpenPrint = async (vNo: number) => {
    try {
      setSelectedVoucherNo(vNo)
      setDetailLoading(true)
      setPrintModalOpen(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vNo}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายละเอียดเอกสารได้")
      const detail = await res.json()
      setVoucherDetail(detail)
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาด")
    } finally {
      setDetailLoading(false)
    }
  }

  // ── Print Action ──
  const handlePrint = () => {
    window.print()
  }

  // ── Filtered Vouchers ──
  const filteredVouchers = useMemo(() => {
    let result = [...vouchers]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        v =>
          v.voucher_no.toString().includes(q) ||
          (v.payee_name && v.payee_name.toLowerCase().includes(q)) ||
          (v.cheque_no && v.cheque_no.toLowerCase().includes(q)) ||
          (v.bank_name && v.bank_name.toLowerCase().includes(q))
      )
    }
    return result.sort((a, b) => b.voucher_no - a.voucher_no)
  }, [vouchers, searchQuery])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredVouchers.length / PAGE_SIZE))
  const paginatedVouchers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredVouchers.slice(start, start + PAGE_SIZE)
  }, [filteredVouchers, page])

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* ── Top Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/disbursement")}
            className="text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            กลับไประบบที่ 3
          </Button>
          <div className="h-4 w-px bg-slate-200" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                APM190C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                จัดทำเอกสารใบอนุมัติจ่าย ที่ผ่านแล้ว
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              พิมพ์และออกเอกสารใบสำคัญอนุมัติการจ่ายเงินที่ผ่านการอนุมัติแล้ว (Approval Voucher Documents)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchDocuments}
            disabled={loading}
            className="text-xs gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
        </div>
      </div>

      {/* ── Search Bar ── */}
      <div className="flex items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setPage(1)
            }}
            className="pl-9 h-9 text-xs"
            maxLength={50}
          />
        </div>
        <div className="text-xs text-slate-500">
          เอกสารที่พร้อมพิมพ์: <span className="font-bold text-slate-800">{vouchers.length}</span> ฉบับ
        </div>
      </div>

      {/* ── Table ── */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50/80 border-b border-slate-200">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 text-center text-xs font-semibold text-slate-600">ลำดับ</TableHead>
                <TableHead className="w-28 text-xs font-semibold text-slate-600">เลขที่ใบอนุมัติ</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">วันที่</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">ชื่อผู้รับเงิน</TableHead>
                <TableHead className="w-36 text-xs font-semibold text-slate-600">ธนาคาร / เช็ค</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดเงินรวม</TableHead>
                <TableHead className="w-24 text-right text-xs font-semibold text-slate-600">หัก ณ ที่จ่าย</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดจ่ายสุทธิ</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">พิมพ์เอกสาร</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && vouchers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดเอกสารใบอนุมัติ...
                  </TableCell>
                </TableRow>
              ) : paginatedVouchers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการเอกสารใบอนุมัติที่ผ่านแล้ว
                  </TableCell>
                </TableRow>
              ) : (
                paginatedVouchers.map((v, idx) => {
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                  return (
                    <TableRow key={v.voucher_no} className="hover:bg-slate-50/80 transition-colors">
                      <TableCell className="text-center font-mono text-xs text-slate-500">
                        {rowIdx}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-slate-800">
                        {v.voucher_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600">
                        {v.voucher_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-800">
                        <div className="font-medium truncate max-w-xs">{v.payee_name || "-"}</div>
                        {v.payee_code && (
                          <span className="text-[10px] font-mono text-slate-400">
                            รหัส: {v.payee_code}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        <div className="truncate max-w-[140px]">{v.bank_name || v.bank_code || "-"}</div>
                        {v.cheque_no && (
                          <div className="text-[10px] font-mono text-slate-500">
                            เช็ค: {v.cheque_no}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-slate-700">
                        {formatCurrency(v.total_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-amber-600">
                        {formatCurrency(v.total_tax)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-emerald-700">
                        {formatCurrency(v.net_amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenPrint(v.voucher_no)}
                          className="h-7 text-xs gap-1 border-rose-200 text-rose-700 hover:bg-rose-50"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          พิมพ์
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* ── Pagination ── */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-500">
          <div>
            แสดง {paginatedVouchers.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredVouchers.length)} จากทั้งหมด{" "}
            {filteredVouchers.length.toLocaleString()} รายการ
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              ก่อนหน้า
            </Button>
            <span className="font-mono text-xs px-2 text-slate-700">
              หน้า {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              ถัดไป
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* ── Print Preview Modal ── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white">
          <DialogHeader className="px-6 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <DialogTitle className="text-sm font-bold text-slate-800">
              ตัวอย่างก่อนพิมพ์: ใบสำคัญอนุมัติการจ่ายเงินเลขที่ {selectedVoucherNo}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 bg-slate-100">
            {detailLoading || !voucherDetail ? (
              <div className="py-20 text-center text-xs text-slate-400">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                กำลังจัดเตรียมเอกสาร...
              </div>
            ) : (
              <div
                ref={printRef}
                className="bg-white p-8 max-w-3xl mx-auto shadow-sm border border-slate-200 rounded text-slate-900 font-sans print:shadow-none print:border-none print:p-0 print:max-w-full"
              >
                {/* Official Voucher Header */}
                <div className="text-center border-b-2 border-slate-900 pb-3">
                  <h2 className="text-lg font-bold">บริษัท โอเพ่นซอฟท์ จำกัด</h2>
                  <p className="text-xs text-slate-600">สำนักงานใหญ่: 123 อาคารพาณิชย์ ถนนสุขุมวิท กรุงเทพฯ 10110</p>
                  <h3 className="text-base font-bold mt-2 tracking-wide uppercase">
                    ใบสำคัญอนุมัติการจ่ายเงิน (PAYMENT APPROVAL VOUCHER)
                  </h3>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 gap-4 py-4 text-xs border-b border-slate-300">
                  <div className="space-y-1">
                    <p><span className="font-semibold">ผู้รับเงิน:</span> {voucherDetail.payee?.payee_name || voucherDetail.header?.payee_name}</p>
                    <p><span className="font-semibold">เลขประจำตัวผู้เสียภาษี:</span> {voucherDetail.payee?.tax_id || "-"}</p>
                    <p><span className="font-semibold">ที่อยู่:</span> {voucherDetail.payee?.address1 || "-"}</p>
                    <p><span className="font-semibold">ธนาคาร:</span> {voucherDetail.header?.bank_name || voucherDetail.header?.bank_code || "-"}</p>
                  </div>
                  <div className="space-y-1 text-right">
                    <p><span className="font-semibold">เลขที่ใบอนุมัติ:</span> <span className="font-mono font-bold text-sm">{voucherDetail.header?.voucher_no}</span></p>
                    <p><span className="font-semibold">วันที่:</span> {voucherDetail.header?.voucher_date_formatted || "-"}</p>
                    <p><span className="font-semibold">เลขที่เช็ค:</span> {voucherDetail.header?.cheque_no || "-"}</p>
                    <p><span className="font-semibold">วันที่เช็ค:</span> {voucherDetail.header?.cheque_date_formatted || "-"}</p>
                  </div>
                </div>

                {/* Invoices Breakdown */}
                <div className="py-4">
                  <div className="text-xs font-bold mb-2">รายการใบแจ้งหนี้ / ใบเสร็จรับเงินที่ตัดจ่าย</div>
                  <table className="w-full text-xs border border-slate-300">
                    <thead className="bg-slate-100 border-b border-slate-300">
                      <tr>
                        <th className="py-1 px-2 text-center w-12 border-r border-slate-300">ลำดับ</th>
                        <th className="py-1 px-2 text-left border-r border-slate-300">เลขที่ใบแจ้งหนี้</th>
                        <th className="py-1 px-2 text-center border-r border-slate-300">วันที่</th>
                        <th className="py-1 px-2 text-right border-r border-slate-300">ยอดเงินรวม</th>
                        <th className="py-1 px-2 text-right border-r border-slate-300">หัก ณ ที่จ่าย</th>
                        <th className="py-1 px-2 text-right">ยอดเงินสุทธิ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {voucherDetail.invoices && voucherDetail.invoices.length > 0 ? (
                        voucherDetail.invoices.map((inv: any, i: number) => (
                          <tr key={i}>
                            <td className="py-1 px-2 text-center border-r border-slate-300 font-mono">{i + 1}</td>
                            <td className="py-1 px-2 border-r border-slate-300 font-mono">{inv.invoice_no}</td>
                            <td className="py-1 px-2 text-center border-r border-slate-300 font-mono">{inv.invoice_date || "-"}</td>
                            <td className="py-1 px-2 text-right border-r border-slate-300 font-mono">{formatCurrency(inv.gross_amount)}</td>
                            <td className="py-1 px-2 text-right border-r border-slate-300 font-mono text-amber-700">{formatCurrency(inv.tax_amount)}</td>
                            <td className="py-1 px-2 text-right font-mono font-bold">{formatCurrency(inv.net_amount)}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-2 text-center text-slate-400">
                            จ่ายตามใบอนุมัติเลขที่ {voucherDetail.header?.voucher_no}
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-900 font-bold bg-slate-50">
                      <tr>
                        <td colSpan={3} className="py-1.5 px-2 text-right border-r border-slate-300">รวมทั้งสิ้น</td>
                        <td className="py-1.5 px-2 text-right border-r border-slate-300 font-mono">
                          {formatCurrency(voucherDetail.header?.total_amount)}
                        </td>
                        <td className="py-1.5 px-2 text-right border-r border-slate-300 font-mono text-amber-700">
                          {formatCurrency(voucherDetail.header?.total_tax)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-slate-900 text-sm">
                          {formatCurrency(voucherDetail.header?.net_amount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* GL Accounting Breakdown */}
                {voucherDetail.gl_entries && voucherDetail.gl_entries.length > 0 && (
                  <div className="py-2 border-t border-slate-300">
                    <div className="text-xs font-bold mb-1">การลงบัญชีแยกประเภท (GL Distribution)</div>
                    <table className="w-full text-[11px] border border-slate-200">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="py-1 px-2 text-left w-24">รหัสบัญชี</th>
                          <th className="py-1 px-2 text-left">ชื่อบัญชี</th>
                          <th className="py-1 px-2 text-right w-24">เดบิต</th>
                          <th className="py-1 px-2 text-right w-24">เครดิต</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {voucherDetail.gl_entries.map((g: any, i: number) => (
                          <tr key={i}>
                            <td className="py-0.5 px-2 font-mono">{g.account_code}</td>
                            <td className="py-0.5 px-2">{g.account_name}</td>
                            <td className="py-0.5 px-2 text-right font-mono">{g.debit > 0 ? formatCurrency(g.debit) : "-"}</td>
                            <td className="py-0.5 px-2 text-right font-mono">{g.credit > 0 ? formatCurrency(g.credit) : "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Signatures Block */}
                <div className="grid grid-cols-4 gap-4 pt-10 text-center text-xs">
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <p>ผู้จัดทำ</p>
                  </div>
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <p>ผู้ตรวจสอบ</p>
                  </div>
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <p>ผู้อนุมัติจ่าย</p>
                  </div>
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <p>ผู้รับเงิน</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPrintModalOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              พิมพ์เอกสารนี้
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
