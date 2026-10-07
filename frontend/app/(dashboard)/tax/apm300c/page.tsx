"use client"

import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  ArrowLeft,
  FileCheck,
  CheckCircle2,
  Calendar,
  Building2,
  FileText,
  ChevronLeft,
  ChevronRight,
  LogOut,
  X,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const PAGE_SIZE = 10

export default function APM300CPage() {
  const router = useRouter()
  // Default Company 99 per AGENTS.md
  const [companyCode, setCompanyCode] = useState("99")
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<any>(null)
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("")
  const [taxInvoiceDate, setTaxInvoiceDate] = useState("10/01/26")
  const [amount, setAmount] = useState<number>(0)
  const [vatAmount, setVatAmount] = useState<number>(0)
  const [actualVat, setActualVat] = useState<number>(0)
  const [submitting, setSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState("")

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/tax/pending-deliveries?company_code=${companyCode}&limit=500`)
      if (res.ok) {
        const json = await res.json()
        setData(json.items || [])
      } else {
        setData([])
      }
    } catch {
      setData([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [companyCode])

  // AS/400 Keyboard Shortcuts: F3 Exit, F5 Refresh
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/tax")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, companyCode])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter(
        (item) =>
          item.delivery_no?.toLowerCase().includes(q) ||
          item.vendor_code?.toLowerCase().includes(q) ||
          item.vendor_name?.toLowerCase().includes(q)
      )
    }
    result.sort((a, b) => as400SortCompare(String(a.delivery_no || ""), String(b.delivery_no || "")))
    return result
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const totalSumAmount = useMemo(() => {
    return filteredData.reduce((acc, row) => acc + (Number(row.amount) || 0), 0)
  }, [filteredData])

  const round = (val: number, dec: number) => {
    const factor = Math.pow(10, dec)
    return Math.round(val * factor) / factor
  }

  const handleOpenConvert = (item: any) => {
    setSelectedItem(item)
    setTaxInvoiceNo(`INV-${item.delivery_no || ""}`)
    setTaxInvoiceDate("10/01/26")
    const baseAmt = Number(item.amount) || 0
    const vatAmt = Number(item.vat_amount) || round(baseAmt * 0.07, 2)
    setAmount(baseAmt)
    setVatAmount(vatAmt)
    setActualVat(vatAmt)
    setIsModalOpen(true)
  }

  const handleAmountChange = (val: number) => {
    setAmount(val)
    const computedVat = round(val * 0.07, 2)
    setVatAmount(computedVat)
    setActualVat(computedVat)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!taxInvoiceNo.trim()) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/tax/convert-invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: selectedItem?.branch_code || "00",
          vendor_code: selectedItem?.vendor_code || "",
          delivery_no: selectedItem?.delivery_no || "",
          tax_invoice_no: taxInvoiceNo.trim(),
          tax_invoice_date: taxInvoiceDate,
          amount,
          vat_amount: vatAmount,
          actual_vat: actualVat,
        }),
      })
      if (res.ok) {
        setSuccessMessage(`เปลี่ยนใบส่งของ ${selectedItem?.delivery_no} เป็นใบกำกับภาษี ${taxInvoiceNo} สำเร็จ`)
        setIsModalOpen(false)
        fetchData()
        setTimeout(() => setSuccessMessage(""), 4000)
      }
    } catch {
      // error handling
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950">
      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/tax")}
            className="h-8 w-8 p-0 text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-900 text-rose-100 shadow-xs">
              APM300C
            </span>
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              บันทึกการเปลี่ยนใบแจ้งหนี้เป็นใบกำกับภาษี (Online Update Delivery No.)
            </h1>
            <Badge variant="outline" className="text-[10px] text-slate-400 border-slate-300">
              ISZLIB/PURSRC
            </Badge>
          </div>
        </div>

        {/* Company & Search */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded text-xs">
            <Building2 className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-500 font-medium">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setPage(1)
              }}
              className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
            >
              <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</option>
              <option value="77">77 — บจก. รวมถาวรพาณิชย์</option>
            </select>
          </div>

          <div className="relative w-64">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาเลขที่ใบส่งของ / ผู้ขาย..."
              className="h-7 pl-8 text-xs bg-slate-50 border-slate-200 focus:bg-white"
            />
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-8 w-8 p-0 text-slate-500"
            title="รีเฟรชข้อมูล (F5)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Sub-Header Notice */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-1.5 flex items-center justify-between gap-3 shrink-0">
        <span className="text-[11px] text-slate-500 italic">
          * ดับเบิลคลิกที่รายการใบส่งของเพื่อเปิดหน้าต่างเปลี่ยนเป็นใบกำกับภาษีทันที
        </span>
        <span className="text-xs text-slate-600 dark:text-slate-400 font-mono">
          รอแปลงใบกำกับภาษี: <strong className="text-rose-600 font-bold">{filteredData.length}</strong> ฉบับ
        </span>
      </div>

      {/* Success Notification */}
      {successMessage && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 flex items-center gap-2 text-xs text-emerald-800 shrink-0">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Table Area */}
      <div className="flex-1 overflow-auto p-3 bg-white dark:bg-slate-900">
        <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="hover:bg-transparent border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-12 text-center text-xs font-bold text-slate-700 py-1.5">#</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">เลขที่ใบส่งของ (Delivery No.)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">วันที่เอกสาร</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">รหัสผู้ขาย</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">ชื่อผู้ขาย (Vendor Name)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">แผนก</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">มูลค่าสินค้า/บริการ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ภาษีมูลค่าเพิ่ม (7%)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ยอดรวมสุทธิ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center w-28">การดำเนินการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-48 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังดึงข้อมูลใบส่งของรอแปลงเป็นใบกำกับภาษี (BIKYM1)...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-48 text-center text-slate-400">
                    ไม่พบรายการใบส่งของที่รอเปลี่ยนเป็นใบกำกับภาษี
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((item, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={idx}
                      onClick={() => setSelectedRowIndex(globalIdx)}
                      onDoubleClick={() => handleOpenConvert(item)}
                      title="ดับเบิลคลิกเพื่อเปลี่ยนเป็นใบกำกับภาษี"
                      className={cn(
                        "h-8 border-b border-slate-100 hover:bg-rose-50/40 cursor-pointer select-none transition-colors",
                        isSelected && "bg-rose-100/50 dark:bg-rose-950/30 font-medium"
                      )}
                    >
                      <TableCell className="text-center text-xs font-mono text-slate-400 py-1">
                        {globalIdx}
                      </TableCell>
                      <TableCell className="text-xs font-mono font-bold text-red-700 dark:text-red-400 py-1">
                        {item.delivery_no}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">{item.delivery_date}</TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">{item.vendor_code}</TableCell>
                      <TableCell className="text-xs font-medium py-1">{item.vendor_name}</TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">
                        <Badge variant="outline" className="text-[10px] py-0 px-1 font-mono">
                          {item.department_code || "03"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-mono text-right py-1">
                        ฿{formatCurrency(item.amount || 0)}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-right py-1 font-semibold text-rose-600">
                        ฿{formatCurrency(item.vat_amount || 0)}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-right py-1 font-bold text-emerald-700 dark:text-emerald-400">
                        ฿{formatCurrency(item.total_amount || 0)}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenConvert(item)
                          }}
                          className="h-6 text-[11px] px-2 bg-rose-600 hover:bg-rose-700 text-white gap-1 shadow-xs"
                        >
                          <FileCheck className="h-3 w-3" />
                          เปลี่ยนเป็นใบกำกับ
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* APM120 Gold Standard Single-Line Sticky Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0 text-xs select-none">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-4 text-slate-600 dark:text-slate-400">
          <span>
            จำนวน: <strong className="text-slate-900 dark:text-slate-100 font-mono">{filteredData.length}</strong> รายการ
          </span>
          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700" />
          <span>
            มูลค่ารวม: <strong className="text-emerald-700 dark:text-emerald-400 font-mono font-semibold">฿{formatCurrency(totalSumAmount)}</strong> บาท
          </span>
        </div>

        {/* Center: Pagination */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono px-1 text-slate-700 dark:text-slate-300">
            {page} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white"
            onClick={() => router.push("/tax")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ─── Convert Invoice Modal ─── */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-lg bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl p-0 overflow-hidden">
          <form onSubmit={handleSubmit}>
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
              <div className="flex items-center gap-2">
                <FileCheck className="h-4 w-4 text-rose-400" />
                <span className="font-semibold text-sm">เปลี่ยนใบส่งของเป็นใบกำกับภาษี (APM300C)</span>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white rounded p-1 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              {/* Document Identity Banner */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700/80 space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">เลขที่ใบส่งของ (Delivery No.):</span>
                  <span className="font-mono font-bold text-red-700 dark:text-red-400 text-sm">
                    {selectedItem?.delivery_no}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">ผู้ขาย / เจ้าหนี้:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedItem?.vendor_code} — {selectedItem?.vendor_name}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">วันที่ส่งของเดิม:</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {selectedItem?.delivery_date}
                  </span>
                </div>
              </div>

              {/* Form Input Fields */}
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    เลขที่ใบกำกับภาษีใหม่ <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    required
                    maxLength={15}
                    value={taxInvoiceNo}
                    onChange={(e) => setTaxInvoiceNo(e.target.value)}
                    className="font-mono font-bold text-xs h-8 uppercase"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    วันที่ใบกำกับภาษี <span className="text-rose-500">*</span>
                  </label>
                  <AS400DatePicker
                    value={taxInvoiceDate}
                    onChange={(val) => setTaxInvoiceDate(val)}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    มูลค่าสินค้า/บริการ (ฐานภาษี)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => handleAmountChange(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="font-mono text-right font-bold text-xs h-8"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    ภาษีมูลค่าเพิ่ม (7%)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={vatAmount}
                    onChange={(e) => setVatAmount(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="font-mono text-right font-bold text-xs h-8 text-rose-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    ยอดรวมทั้งสิ้น
                  </label>
                  <div className="h-8 px-2.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-end font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400">
                    ฿{formatCurrency(round(amount + vatAmount, 2))}
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
                className="h-7 text-xs"
              >
                ยกเลิก (Esc)
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1"
              >
                {submitting ? (
                  <RefreshCw className="h-3 w-3 animate-spin" />
                ) : (
                  <FileCheck className="h-3 w-3" />
                )}
                ยืนยันเปลี่ยนเป็นใบกำกับ
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
