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
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  ArrowLeft,
  CheckSquare,
  Square,
  Save,
  CheckCircle2,
  Building2,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  LogOut,
  FileText,
  X,
  Printer,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"

const PAGE_SIZE = 10

export default function APM320CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [month, setMonth] = useState("01/26")
  const [period, setPeriod] = useState<number>(0)
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [selectedInvoices, setSelectedInvoices] = useState<Set<string>>(new Set())
  const [submitting, setSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Voucher preview modal
  const [selectedVoucher, setSelectedVoucher] = useState<any | null>(null)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/tax/input-tax?company_code=${companyCode}&month=${month}&limit=500`)
      if (res.ok) {
        const json = await res.json()
        const items = json.items || []
        setData(items)
        setSelectedInvoices(new Set(items.map((i: any) => i.tax_invoice_no)))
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
  }, [companyCode, month, period])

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
  }, [router, companyCode, month, period])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter(
        (item) =>
          item.tax_invoice_no?.toLowerCase().includes(q) ||
          item.vendor_code?.toLowerCase().includes(q) ||
          item.vendor_name?.toLowerCase().includes(q)
      )
    }
    result.sort((a, b) => as400SortCompare(String(a.tax_invoice_no || ""), String(b.tax_invoice_no || "")))
    return result
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const toggleSelect = (taxNo: string) => {
    setSelectedInvoices((prev) => {
      const next = new Set(prev)
      if (next.has(taxNo)) {
        next.delete(taxNo)
      } else {
        next.add(taxNo)
      }
      return next
    })
  }

  const handleSelectAll = () => {
    if (selectedInvoices.size === filteredData.length) {
      setSelectedInvoices(new Set())
    } else {
      setSelectedInvoices(new Set(filteredData.map((i) => i.tax_invoice_no)))
    }
  }

  const selectedTotals = useMemo(() => {
    return filteredData
      .filter((i) => selectedInvoices.has(i.tax_invoice_no))
      .reduce(
        (acc, i) => ({
          count: acc.count + 1,
          base: acc.base + (Number(i.base_amount) || 0),
          vat: acc.vat + (Number(i.vat_amount) || 0),
        }),
        { count: 0, base: 0, vat: 0 }
      )
  }, [filteredData, selectedInvoices])

  const handleSaveSelection = async () => {
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/tax/select-input-tax", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: "00",
          tax_type: "INPUT",
          invoice_numbers: Array.from(selectedInvoices),
          selected: true,
          period: period,
        }),
      })
      if (res.ok) {
        setSuccessMessage(`บันทึกเลือกยื่นภาษีซื้อ ภ.พ.30 จำนวน ${selectedInvoices.size} รายการ สำเร็จ (งวดที่ ${period})`)
        setTimeout(() => setSuccessMessage(""), 4000)
      }
    } catch {
      // error handling
    } finally {
      setSubmitting(false)
    }
  }

  const handleOpenVoucher = (row: any) => {
    setSelectedVoucher(row)
    setVoucherModalOpen(true)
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
              APM320C
            </span>
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              เลือกใบกำกับภาษีซื้อที่ต้องการทำการยื่น (Select Purchase Tax Invoice For V.A.T.)
            </h1>
            <Badge variant="outline" className="text-[10px] text-slate-400 border-slate-300">
              ISZLIB/PURSRC
            </Badge>
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap">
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

          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded text-xs">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-500 font-medium">เดือนภาษี:</span>
            <input
              type="text"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              maxLength={5}
              className="w-16 bg-white dark:bg-slate-900 border border-slate-300 rounded px-1.5 py-0.5 text-center font-mono font-bold text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded text-xs">
            <Layers className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-500 font-medium">งวดยื่น:</span>
            <select
              value={period}
              onChange={(e) => {
                setPeriod(Number(e.target.value))
                setPage(1)
              }}
              className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
            >
              <option value={0}>0 — ปกติ</option>
              <option value={1}>1 — ยื่นเพิ่มเติม 1</option>
              <option value={2}>2 — ยื่นเพิ่มเติม 2</option>
              <option value={3}>3 — ยื่นเพิ่มเติม 3</option>
            </select>
          </div>

          <div className="relative w-52">
            <Search className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาเลขที่ / ผู้ขาย..."
              className="h-7 pl-7 text-xs bg-slate-50 border-slate-200 focus:bg-white"
            />
          </div>

          <Button
            size="sm"
            onClick={handleSaveSelection}
            disabled={submitting}
            className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1 shadow-xs"
          >
            <Save className="h-3.5 w-3.5" />
            บันทึกการเลือก
          </Button>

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
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSelectAll}
            className="h-6 text-[11px] px-2 text-slate-700 border-slate-300"
          >
            {selectedInvoices.size === filteredData.length ? "ยกเลิกเลือกทั้งหมด" : "เลือกทั้งหมด"}
          </Button>
          <span className="text-[11px] text-slate-400 italic hidden md:inline">
            * ดับเบิลคลิกที่รายการเพื่อดูตัวอย่างเอกสารก่อนพิมพ์
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-slate-600 dark:text-slate-400">
            เลือกแล้ว: <strong className="text-rose-600 font-bold">{selectedTotals.count}</strong> / {filteredData.length} รายการ
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            ภาษีที่เลือก: <strong className="text-rose-600 font-bold">฿{formatCurrency(selectedTotals.vat)}</strong>
          </span>
        </div>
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
                <TableHead className="w-10 text-center py-1.5">
                  <input
                    type="checkbox"
                    checked={filteredData.length > 0 && selectedInvoices.size === filteredData.length}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 text-rose-600 cursor-pointer"
                  />
                </TableHead>
                <TableHead className="w-12 text-center text-xs font-bold text-slate-700 py-1.5">#</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">เลขที่ใบกำกับภาษี</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">วันที่ใบกำกับ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">รหัสผู้ขาย</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">ชื่อผู้ขาย / ผู้ประกอบการ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">มูลค่าฐานภาษี</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ภาษีซื้อ (7%)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ยอดรวมทั้งสิ้น</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">สถานะการเลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-48 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลใบกำกับภาษีซื้อ...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-48 text-center text-slate-400">
                    ไม่พบรายการใบกำกับภาษีซื้อในงวดนี้
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((item, idx) => {
                  const isChecked = selectedInvoices.has(item.tax_invoice_no)
                  const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={idx}
                      onClick={() => {
                        setSelectedRowIndex(globalIdx)
                        toggleSelect(item.tax_invoice_no)
                      }}
                      onDoubleClick={() => handleOpenVoucher(item)}
                      title="ดับเบิลคลิกเพื่อดูตัวอย่างเอกสารก่อนพิมพ์"
                      className={cn(
                        "h-8 border-b border-slate-100 hover:bg-rose-50/40 cursor-pointer select-none transition-colors",
                        isChecked && "bg-rose-50/20",
                        isSelected && "bg-rose-100/50 dark:bg-rose-950/30 font-medium"
                      )}
                    >
                      <TableCell className="text-center py-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(item.tax_invoice_no)}
                          className="rounded border-slate-300 text-rose-600 cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="text-center text-xs font-mono text-slate-400 py-1">
                        {globalIdx}
                      </TableCell>
                      <TableCell className="text-xs font-mono font-bold text-red-700 dark:text-red-400 py-1">
                        {item.tax_invoice_no}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">{item.tax_date}</TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">{item.vendor_code}</TableCell>
                      <TableCell className="text-xs font-medium py-1">{item.vendor_name}</TableCell>
                      <TableCell className="text-xs font-mono text-right py-1">
                        ฿{formatCurrency(item.base_amount || 0)}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-right py-1 font-semibold text-rose-600">
                        ฿{formatCurrency(item.vat_amount || 0)}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-right py-1 font-bold text-emerald-700 dark:text-emerald-400">
                        ฿{formatCurrency(item.total_amount || 0)}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        {isChecked ? (
                          <Badge className="text-[10px] bg-emerald-600 hover:bg-emerald-600 text-white font-mono">
                            เลือกยื่น ภ.พ.30
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-slate-400 font-mono">
                            ไม่เลือก
                          </Badge>
                        )}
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
            แสดง {paginatedData.length} จากทั้งหมด <strong className="text-slate-900 dark:text-slate-100 font-mono">{filteredData.length}</strong> รายการ
          </span>
          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700" />
          <span>
            ฐานภาษีที่เลือก: <strong className="text-slate-900 dark:text-slate-100 font-mono font-semibold">฿{formatCurrency(selectedTotals.base)}</strong>
          </span>
          <span>
            ภาษีซื้อที่เลือก: <strong className="text-rose-600 font-mono font-bold">฿{formatCurrency(selectedTotals.vat)}</strong>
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

      {/* ─── Voucher Preview Modal ─── */}
      <Dialog open={voucherModalOpen} onOpenChange={setVoucherModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl p-0 overflow-hidden text-xs">
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-rose-400" />
              <span className="font-semibold text-sm">
                ตัวอย่างใบกำกับภาษีซื้อ #{selectedVoucher?.tax_invoice_no}
              </span>
            </div>
            <button
              onClick={() => setVoucherModalOpen(false)}
              className="text-slate-400 hover:text-white rounded p-1 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="p-4 space-y-3">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700/80 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">เลขที่ใบกำกับภาษี:</span>
                <span className="font-mono font-bold text-red-700 dark:text-red-400">{selectedVoucher?.tax_invoice_no}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">วันที่:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{selectedVoucher?.tax_date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ผู้ขาย:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedVoucher?.vendor_code} — {selectedVoucher?.vendor_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">เลขประจำตัวผู้เสียภาษี:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{selectedVoucher?.tax_id || "-"}</span>
              </div>
            </div>
            <div className="border border-slate-200 rounded p-2.5 bg-slate-50 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">มูลค่าฐานภาษี:</span>
                <span className="font-mono font-semibold">฿{formatCurrency(selectedVoucher?.base_amount || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">ภาษีมูลค่าเพิ่ม (7%):</span>
                <span className="font-mono font-bold text-rose-600">฿{formatCurrency(selectedVoucher?.vat_amount || 0)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 font-bold">
                <span>ยอดรวมสุทธิ:</span>
                <span className="font-mono text-emerald-700">฿{formatCurrency(selectedVoucher?.total_amount || 0)}</span>
              </div>
            </div>
          </div>
          <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 flex justify-end">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setVoucherModalOpen(false)}>
              ปิด
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
