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
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  ArrowLeft,
  Edit3,
  CheckCircle2,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  LogOut,
  X,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"

const PAGE_SIZE = 10

export default function ARM310CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [month, setMonth] = useState("01/26")
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Edit Modal State
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<any>(null)
  const [vatType, setVatType] = useState("1")
  const [description, setDescription] = useState("")
  const [exchangeRate, setExchangeRate] = useState<number>(1.0)
  const [submitting, setSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState("")

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/tax/output-tax?company_code=${companyCode}&month=${month}&limit=500`)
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
  }, [companyCode, month])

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
  }, [router, companyCode, month])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter(
        (item) =>
          item.tax_invoice_no?.toLowerCase().includes(q) ||
          item.customer_code?.toLowerCase().includes(q) ||
          item.customer_name?.toLowerCase().includes(q)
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

  const handleOpenEdit = (item: any) => {
    setSelectedItem(item)
    setVatType("1")
    setDescription("ขายสินค้า / ให้บริการ")
    setExchangeRate(1.0)
    setIsEditOpen(true)
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await fetch(`/api/v1/tax/output-tax/${encodeURIComponent(selectedItem?.tax_invoice_no)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: selectedItem?.branch_code || "00",
          tax_invoice_no: selectedItem?.tax_invoice_no,
          vat_type: vatType,
          description: description,
          exchange_rate: exchangeRate,
        }),
      })
      if (res.ok) {
        setSuccessMessage(`แก้ไขรายละเอียดใบกำกับภาษีขาย ${selectedItem?.tax_invoice_no} เรียบร้อยแล้ว`)
        setIsEditOpen(false)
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
              ARM310C
            </span>
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              บันทึกแก้ไขรายละเอียดของใบกำกับภาษีขาย (Online Update Sales V.A.T. Type)
            </h1>
            <Badge variant="outline" className="text-[10px] text-slate-400 border-slate-300">
              ISZLIB/CUSSRC
            </Badge>
          </div>
        </div>

        {/* Filters */}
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

          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded text-xs">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-500 font-medium">เดือน (MM/YY):</span>
            <input
              type="text"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              maxLength={5}
              className="w-16 bg-white dark:bg-slate-900 border border-slate-300 rounded px-1.5 py-0.5 text-center font-mono font-bold text-xs"
            />
          </div>

          <div className="relative w-56">
            <Search className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาเลขที่ / ลูกค้า..."
              className="h-7 pl-7 text-xs bg-slate-50 border-slate-200 focus:bg-white"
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
          * ดับเบิลคลิกที่รายการใบกำกับภาษีขายเพื่อเปิดหน้าต่างแก้ไขทันที
        </span>
        <span className="text-xs text-slate-600 dark:text-slate-400 font-mono">
          ทั้งหมด: <strong className="text-slate-900 dark:text-slate-100">{filteredData.length}</strong> รายการ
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
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">เลขที่ใบกำกับภาษีขาย</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">วันที่ใบกำกับ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">รหัสลูกค้า</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">ชื่อลูกค้า / ผู้ซื้อสินค้า</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">มูลค่าฐานภาษี</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ภาษีขาย (7%)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ยอดรวมทั้งสิ้น</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center w-24">แก้ไข</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-48 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลใบกำกับภาษีขาย (BIKRT9)...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-48 text-center text-slate-400">
                    ไม่พบรายการใบกำกับภาษีขายตามเงื่อนไข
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
                      onDoubleClick={() => handleOpenEdit(item)}
                      title="ดับเบิลคลิกเพื่อแก้ไขรายละเอียด"
                      className={cn(
                        "h-8 border-b border-slate-100 hover:bg-rose-50/40 cursor-pointer select-none transition-colors",
                        isSelected && "bg-rose-100/50 dark:bg-rose-950/30 font-medium"
                      )}
                    >
                      <TableCell className="text-center text-xs font-mono text-slate-400 py-1">
                        {globalIdx}
                      </TableCell>
                      <TableCell className="text-xs font-mono font-bold text-red-700 dark:text-red-400 py-1">
                        {item.tax_invoice_no}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">{item.tax_date}</TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">{item.customer_code}</TableCell>
                      <TableCell className="text-xs font-medium py-1">{item.customer_name}</TableCell>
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
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenEdit(item)
                          }}
                          className="h-6 text-[11px] px-2 text-slate-700 border-slate-300 gap-1 hover:bg-rose-50"
                        >
                          <Edit3 className="h-3 w-3 text-rose-600" />
                          แก้ไข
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
            แสดง {paginatedData.length} จากทั้งหมด <strong className="text-slate-900 dark:text-slate-100 font-mono">{filteredData.length}</strong> รายการ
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

      {/* ─── Edit Output Tax Modal ─── */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl p-0 overflow-hidden text-xs">
          <form onSubmit={handleSaveEdit}>
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4 w-4 text-rose-400" />
                <span className="font-semibold text-sm">แก้ไขรายละเอียดใบกำกับภาษีขาย (ARM310C)</span>
              </div>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="text-slate-400 hover:text-white rounded p-1 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700/80 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่ใบกำกับภาษีขาย:</span>
                  <span className="font-mono font-bold text-red-700 dark:text-red-400">
                    {selectedItem?.tax_invoice_no}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{selectedItem?.tax_date}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ลูกค้า:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedItem?.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ภาษีขาย (7%):</span>
                  <span className="font-mono font-bold text-rose-600">฿{formatCurrency(selectedItem?.vat_amount || 0)}</span>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  ประเภทภาษีมูลค่าเพิ่ม (Sales V.A.T. Type)
                </label>
                <select
                  value={vatType}
                  onChange={(e) => setVatType(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                >
                  <option value="1">1 — ภาษีขายอัตราปกติ (7%)</option>
                  <option value="2">2 — ภาษีขายอัตราศูนย์ (0% ส่งออก/บริการต่างประเทศ)</option>
                  <option value="3">3 — รายได้ที่ได้รับยกเว้นภาษีมูลค่าเพิ่ม (Exempt)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  คำอธิบายรายการ / หมายเหตุ
                </label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  อัตราแลกเปลี่ยน (Exchange Rate)
                </label>
                <Input
                  type="number"
                  step="0.0001"
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(parseFloat(e.target.value) || 1.0)}
                  onFocus={(e) => e.target.select()}
                  className="h-8 font-mono text-xs w-28"
                />
              </div>
            </div>

            <DialogFooter className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditOpen(false)}
                className="h-7 text-xs"
              >
                ยกเลิก
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
              >
                บันทึกการแก้ไข
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
