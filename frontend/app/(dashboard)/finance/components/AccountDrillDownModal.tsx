"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
  FileText,
  Calendar,
  DollarSign,
  Printer,
  RefreshCw,
  X,
  CreditCard,
  Building2,
  Clock,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"

interface MonthlyBalance {
  period: number
  amount: number
}

interface JournalVoucher {
  doc_date: string
  doc_no: string
  doc_code: string
  narration: string
  dr_cr: string
  amount: number
  user_id: string
}

interface AccountDetailsResponse {
  account_code: string
  account_name: string
  eng_name: string
  company_code: string
  company_name: string
  beginning_balance: number
  monthly_balances: MonthlyBalance[]
  recent_vouchers: JournalVoucher[]
}

interface AccountDrillDownModalProps {
  isOpen: boolean
  onClose: () => void
  accountCode: string
  accountName?: string
  companyCode?: string
}

export function AccountDrillDownModal({
  isOpen,
  onClose,
  accountCode,
  accountName = "",
  companyCode = "99",
}: AccountDrillDownModalProps) {
  const [data, setData] = useState<AccountDetailsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<"monthly" | "vouchers">("monthly")

  useEffect(() => {
    if (!isOpen || !accountCode) return
    const fetchDetails = async () => {
      setLoading(true)
      try {
        const res = await fetch(
          `/api/v1/finance/account-details/${encodeURIComponent(accountCode)}?company_code=${companyCode}`
        )
        if (res.ok) {
          const json = await res.json()
          setData(json)
        } else {
          setData(null)
        }
      } catch (err) {
        console.error("Failed to fetch account drilldown details:", err)
        setData(null)
      } finally {
        setLoading(false)
      }
    }
    fetchDetails()
  }, [isOpen, accountCode, companyCode])

  // Format AS/400 6-digit numeric date (e.g. 260110 -> 10/01/26)
  const formatAs400Date = (dStr: string) => {
    if (!dStr || dStr.length !== 6) return dStr || "-"
    const yy = dStr.slice(0, 2)
    const mm = dStr.slice(2, 4)
    const dd = dStr.slice(4, 6)
    return `${dd}/${mm}/${yy}`
  }

  const handlePrint = () => {
    printElement(
      "fn-account-drilldown-print-area",
      `รายงานรายละเอียดบัญชี ${accountCode} - ${data?.account_name || accountName}`
    )
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col bg-white p-0 gap-0 overflow-hidden shadow-2xl border border-slate-300">
        {/* Modal Header */}
        <DialogHeader className="bg-slate-900 text-white px-5 py-3.5 flex flex-row items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
              DRILL-DOWN
            </span>
            <div>
              <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
                รายละเอียดบัญชี: <span className="font-mono text-rose-300">{accountCode}</span>
                <span className="text-slate-300 font-normal">
                  — {data?.account_name || accountName}
                </span>
              </DialogTitle>
              <p className="text-[11px] text-slate-400 mt-0.5">
                ฐานข้อมูล AS/400 GSKTYY (งบทดลอง 12 งวด) & GSKGT2 (สมุดรายวันทั่วไป) • บริษัท {companyCode}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 mr-6">
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              disabled={loading || !data}
              className="h-7 text-xs bg-slate-800 text-white border-slate-700 hover:bg-slate-700"
            >
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์
            </Button>
          </div>
        </DialogHeader>

        {/* Tab View Selector */}
        <div className="bg-slate-100 border-b border-slate-200 px-5 py-2 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("monthly")}
              className={cn(
                "px-3 py-1 rounded text-xs font-semibold transition-colors flex items-center gap-1.5",
                activeTab === "monthly"
                  ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                  : "text-slate-600 hover:bg-slate-200/70"
              )}
            >
              <Calendar className="h-3.5 w-3.5 text-rose-500" />
              ยอดเคลื่อนไหว 12 งวด (GSKTYY)
            </button>
            <button
              onClick={() => setActiveTab("vouchers")}
              className={cn(
                "px-3 py-1 rounded text-xs font-semibold transition-colors flex items-center gap-1.5",
                activeTab === "vouchers"
                  ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                  : "text-slate-600 hover:bg-slate-200/70"
              )}
            >
              <CreditCard className="h-3.5 w-3.5 text-blue-500" />
              รายการสมุดรายวันล่าสุด (GSKGT2)
              {data && (
                <Badge variant="outline" className="text-[10px] ml-1 bg-blue-50 text-blue-700 border-blue-200">
                  {data.recent_vouchers.length}
                </Badge>
              )}
            </button>
          </div>

          <div className="text-xs font-mono font-semibold text-slate-700">
            ยอดยกมาต้นปี:{" "}
            <span
              className={cn(
                "font-bold",
                (data?.beginning_balance || 0) < 0 ? "text-rose-600" : "text-slate-900"
              )}
            >
              {formatCurrency(data?.beginning_balance || 0)}
            </span>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div
          id="fn-account-drilldown-print-area"
          className="flex-1 overflow-auto p-5 bg-slate-50/50"
        >
          {loading ? (
            <div className="py-16 text-center text-xs text-slate-400">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
              กำลังโหลดรายละเอียดยอดเคลื่อนไหวบัญชี {accountCode}...
            </div>
          ) : !data ? (
            <div className="py-16 text-center text-xs text-slate-400">
              ไม่พบข้อมูลรายละเอียดสำหรับบัญชี {accountCode} ในบริษัท {companyCode}
            </div>
          ) : activeTab === "monthly" ? (
            <div className="space-y-4">
              {/* Account Summary Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white border border-slate-200 rounded p-3 shadow-sm">
                  <span className="text-[11px] text-slate-500 block">รหัสบัญชี & ชื่อไทย</span>
                  <div className="text-xs font-bold text-slate-900 mt-0.5 font-mono">
                    {data.account_code}
                  </div>
                  <div className="text-xs text-slate-700 mt-0.5 font-medium">
                    {data.account_name}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded p-3 shadow-sm">
                  <span className="text-[11px] text-slate-500 block">ชื่อภาษาอังกฤษ (English)</span>
                  <div className="text-xs text-slate-800 mt-1 font-mono">
                    {data.eng_name || "-"}
                  </div>
                  <span className="text-[10px] text-slate-400 block mt-1">
                    บริษัท: {data.company_name}
                  </span>
                </div>

                <div className="bg-white border border-slate-200 rounded p-3 shadow-sm">
                  <span className="text-[11px] text-slate-500 block">ยอดรวมทั้งปี (YTD Total)</span>
                  <div
                    className={cn(
                      "text-sm font-bold font-mono mt-1",
                      data.monthly_balances[11]?.amount < 0 ? "text-rose-600" : "text-slate-900"
                    )}
                  >
                    {formatCurrency(data.monthly_balances[11]?.amount || 0)}
                  </div>
                  <span className="text-[10px] text-slate-400 block mt-1">
                    ยอดสะสม ณ สิ้นงวดที่ 12
                  </span>
                </div>
              </div>

              {/* 12 Months Table */}
              <div className="bg-white rounded border border-slate-200 overflow-hidden shadow-sm">
                <Table>
                  <TableHeader className="bg-slate-100">
                    <TableRow className="h-8 border-b border-slate-200">
                      <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 py-1">
                        งวดที่
                      </TableHead>
                      <TableHead className="text-[11px] font-bold text-slate-700 py-1">
                        ประจำงวดเดือน
                      </TableHead>
                      <TableHead className="text-right text-[11px] font-bold text-slate-700 py-1 px-4">
                        ยอดสะสมตามบัญชี (บาท)
                      </TableHead>
                      <TableHead className="text-center text-[11px] font-bold text-slate-700 py-1 w-24">
                        สถานะ
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.monthly_balances.map((m) => {
                      const isNegative = m.amount < 0
                      return (
                        <TableRow
                          key={m.period}
                          className="h-8 border-b border-slate-100 hover:bg-slate-50 text-xs"
                        >
                          <TableCell className="text-center font-mono font-bold text-slate-700 py-1">
                            {m.period}
                          </TableCell>
                          <TableCell className="py-1 text-slate-700">
                            งวดบัญชีที่ {m.period} (ประจำเดือนที่ {m.period})
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono font-semibold py-1 px-4",
                              isNegative ? "text-rose-600 font-bold" : "text-slate-900"
                            )}
                          >
                            {formatCurrency(m.amount)}
                          </TableCell>
                          <TableCell className="text-center py-1">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-mono",
                                m.amount !== 0
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-slate-50 text-slate-400 border-slate-200"
                              )}
                            >
                              {m.amount !== 0 ? "มีรายการ" : "คงที่"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-white rounded border border-slate-200 overflow-hidden shadow-sm">
                <Table>
                  <TableHeader className="bg-slate-100">
                    <TableRow className="h-8 border-b border-slate-200">
                      <TableHead className="w-12 text-center text-[11px] font-bold text-slate-700 py-1">
                        #
                      </TableHead>
                      <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 py-1">
                        วันที่เอกสาร
                      </TableHead>
                      <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 py-1">
                        เลขที่ใบสำคัญ
                      </TableHead>
                      <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 py-1">
                        รหัสเอกสาร
                      </TableHead>
                      <TableHead className="text-[11px] font-bold text-slate-700 py-1">
                        คำอธิบายรายการ (Narration)
                      </TableHead>
                      <TableHead className="w-12 text-center text-[11px] font-bold text-slate-700 py-1">
                        DR/CR
                      </TableHead>
                      <TableHead className="w-28 text-right text-[11px] font-bold text-slate-700 py-1 px-3">
                        จำนวนเงิน
                      </TableHead>
                      <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 py-1">
                        ผู้บันทึก
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.recent_vouchers.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={8}
                          className="h-28 text-center text-xs text-slate-400"
                        >
                          ไม่พบรายการบันทึกสมุดรายวันในตาราง GSKGT2 สำหรับรหัสบัญชีนี้
                        </TableCell>
                      </TableRow>
                    ) : (
                      data.recent_vouchers.map((v, idx) => (
                        <TableRow
                          key={idx}
                          className="h-8 border-b border-slate-100 hover:bg-slate-50 text-xs"
                        >
                          <TableCell className="text-center font-mono text-[10px] text-slate-400 py-1">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1 text-slate-700">
                            {formatAs400Date(v.doc_date)}
                          </TableCell>
                          <TableCell className="text-center font-mono font-bold text-indigo-700 py-1">
                            {v.doc_no}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1 text-slate-600">
                            {v.doc_code}
                          </TableCell>
                          <TableCell className="py-1 text-slate-800">
                            {v.narration}
                          </TableCell>
                          <TableCell className="text-center py-1">
                            <span
                              className={cn(
                                "font-mono font-bold px-1.5 py-0.5 rounded text-[10px]",
                                v.dr_cr === "D"
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-purple-100 text-purple-700"
                              )}
                            >
                              {v.dr_cr}
                            </span>
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-slate-900 py-1 px-3">
                            {formatCurrency(v.amount)}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[10px] text-slate-500 py-1">
                            {v.user_id || "-"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <DialogFooter className="bg-white border-t border-slate-200 px-5 py-2.5 flex items-center justify-between shrink-0">
          <div className="text-[11px] text-slate-500">
            กดปุ่ม <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border text-slate-700 font-mono text-[10px]">Esc</kbd> หรือคลิกปุ่มปิดเพื่อกลับสู่หน้างบการเงิน
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 px-4 text-xs font-semibold"
          >
            ปิดหน้าต่าง
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
