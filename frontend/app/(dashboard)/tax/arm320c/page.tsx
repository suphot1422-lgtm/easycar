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
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function ARM320CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("77")
  const [month, setMonth] = useState("01/26")
  const [period, setPeriod] = useState<number>(0)
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [selectedInvoices, setSelectedInvoices] = useState<Set<string>>(new Set())
  const [submitting, setSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState("")

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/tax/output-tax?company_code=${companyCode}&month=${month}&limit=200`)
      if (res.ok) {
        const json = await res.json()
        const items = json.items || []
        setData(items)
        setSelectedInvoices(new Set(items.map((i: any) => i.tax_invoice_no)))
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

  const filteredData = useMemo(() => {
    if (!search.trim()) return data
    const q = search.toLowerCase()
    return data.filter(
      (item) =>
        item.tax_invoice_no?.toLowerCase().includes(q) ||
        item.customer_code?.toLowerCase().includes(q) ||
        item.customer_name?.toLowerCase().includes(q)
    )
  }, [data, search])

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
      const res = await fetch("/api/v1/tax/select-output-tax", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: "00",
          tax_type: "OUTPUT",
          invoice_numbers: Array.from(selectedInvoices),
          selected: true,
          period: period,
        }),
      })
      if (res.ok) {
        setSuccessMessage(`บันทึกเลือกยื่นภาษีขาย ภ.พ.30 จำนวน ${selectedInvoices.size} รายการ สำเร็จ (งวดที่ ${period})`)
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
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/tax")}
            className="h-8 w-8 p-0 text-slate-500"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-900 text-rose-100 shadow-xs">
              ARM320C
            </span>
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              เลือกใบกำกับภาษีขายที่ต้องการทำการยื่น (Select Sales Tax Invoice For V.A.T.)
            </h1>
            <Badge variant="outline" className="text-[10px] text-slate-400 border-slate-300">
              ISZLIB/CUSSRC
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
              onChange={(e) => setCompanyCode(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
            >
              <option value="77">77 — บจก. รวมถาวรพาณิชย์</option>
              <option value="99">99 — สำนักงานใหญ่ ระยอง</option>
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
              onChange={(e) => setPeriod(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
            >
              <option value={0}>0 — ยื่นปกติ</option>
              <option value={1}>1 — ยื่นเพิ่มเติม 1</option>
              <option value={2}>2 — ยื่นเพิ่มเติม 2</option>
            </select>
          </div>

          <Button
            size="sm"
            onClick={handleSaveSelection}
            disabled={submitting || selectedInvoices.size === 0}
            className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white font-bold shadow-xs"
          >
            <Save className="h-3.5 w-3.5 mr-1" />
            {submitting ? "กำลังบันทึก..." : `บันทึกเลือกยื่น (${selectedInvoices.size})`}
          </Button>

          <Button variant="ghost" size="sm" onClick={fetchData} className="h-8 w-8 p-0 text-slate-500">
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Success Notification */}
      {successMessage && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 flex items-center gap-2 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Sub-Header: Search & Selection Stats */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSelectAll}
            className="h-7 text-xs text-slate-600"
          >
            {selectedInvoices.size === filteredData.length ? (
              <>
                <Square className="h-3.5 w-3.5 mr-1 text-slate-400" />
                ยกเลิกทั้งหมด
              </>
            ) : (
              <>
                <CheckSquare className="h-3.5 w-3.5 mr-1 text-rose-600" />
                เลือกทั้งหมด
              </>
            )}
          </Button>
          <span className="text-xs text-slate-500">
            เลือกแล้ว: <strong className="text-rose-600 font-mono">{selectedInvoices.size}</strong> จาก {filteredData.length} ใบ
          </span>
        </div>

        <div className="relative w-64">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาเลขที่ใบกำกับ / ลูกค้า..."
            className="h-8 pl-8 text-xs bg-slate-50 border-slate-200"
          />
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto p-4 bg-white dark:bg-slate-900">
        <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="hover:bg-transparent border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-10 text-center text-xs font-bold text-slate-700 py-1.5">เลือก</TableHead>
                <TableHead className="w-12 text-center text-xs font-bold text-slate-700 py-1.5">ลำดับ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">เลขที่ใบกำกับภาษีขาย</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">วันที่ใบกำกับ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">ชื่อลูกค้า (Customer Name)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">เลขประจำตัวผู้เสียภาษี (13 หลัก)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">มูลค่าฐานภาษี</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ภาษีขาย (7%)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังดึงข้อมูลใบกำกับภาษีขาย...
                  </TableCell>
                </TableRow>
              ) : filteredData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-slate-400">
                    ไม่พบรายการใบกำกับภาษีขาย
                  </TableCell>
                </TableRow>
              ) : (
                filteredData.map((item, idx) => {
                  const isChecked = selectedInvoices.has(item.tax_invoice_no)
                  return (
                    <TableRow
                      key={idx}
                      onClick={() => toggleSelect(item.tax_invoice_no)}
                      className={cn(
                        "h-8 border-b border-slate-100 hover:bg-rose-50/40 cursor-pointer transition-colors",
                        isChecked && "bg-rose-50/20"
                      )}
                    >
                      <TableCell className="text-center py-1">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}} // Handled by row click
                          className="rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="text-center text-xs font-mono text-slate-400 py-1">{idx + 1}</TableCell>
                      <TableCell className="text-xs font-mono font-bold text-red-700 dark:text-red-400 py-1">
                        {item.tax_invoice_no}
                      </TableCell>
                      <TableCell className="text-xs font-mono py-1">{item.tax_date}</TableCell>
                      <TableCell className="text-xs font-medium py-1">{item.customer_name}</TableCell>
                      <TableCell className="text-xs font-mono py-1">{item.tax_id || "-"}</TableCell>
                      <TableCell className="text-xs font-mono text-right py-1">
                        ฿{formatCurrency(item.base_amount || 0)}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-right py-1 font-semibold text-rose-600">
                        ฿{formatCurrency(item.vat_amount || 0)}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <Badge variant="outline" className="text-[10px] py-0 px-1 border-emerald-300 text-emerald-700 bg-emerald-50">
                          {item.status || "ACTIVE"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Sticky Bottom Summary Bar */}
      <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0 shadow-lg border-t border-slate-800">
        <div className="flex items-center gap-4">
          <span className="text-slate-400">
            ยอดรวมที่เลือกยื่น: <strong className="text-white font-mono">{selectedTotals.count}</strong> รายการ
          </span>
          <div className="h-3.5 w-px bg-slate-700" />
          <span className="font-mono">
            มูลค่าฐานภาษีรวม: <strong className="text-amber-300">฿{formatCurrency(selectedTotals.base)}</strong>
          </span>
          <div className="h-3.5 w-px bg-slate-700" />
          <span className="font-mono">
            ภาษีขายรวม (7%): <strong className="text-rose-400 text-sm">฿{formatCurrency(selectedTotals.vat)}</strong>
          </span>
        </div>

        <Button
          size="sm"
          onClick={handleSaveSelection}
          disabled={submitting || selectedInvoices.size === 0}
          className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white font-bold"
        >
          <Save className="h-3.5 w-3.5 mr-1" />
          ยืนยันยื่นภาษีขาย (Enter)
        </Button>
      </div>
    </div>
  )
}
