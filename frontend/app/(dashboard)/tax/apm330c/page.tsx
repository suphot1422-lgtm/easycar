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
  Edit3,
  CheckCircle2,
  Building2,
  Calendar,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function APM330CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("77")
  const [month, setMonth] = useState("01/26")
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")

  // Edit Modal State
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<any>(null)
  const [newTaxInvoiceNo, setNewTaxInvoiceNo] = useState("")
  const [vendorCode, setVendorCode] = useState("")
  const [vendorName, setVendorName] = useState("")
  const [branchNo, setBranchNo] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState("")

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/tax/input-tax?company_code=${companyCode}&month=${month}&limit=100`)
      if (res.ok) {
        const json = await res.json()
        setData(json.items || [])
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

  const filteredData = useMemo(() => {
    if (!search.trim()) return data
    const q = search.toLowerCase()
    return data.filter(
      (item) =>
        item.tax_invoice_no?.toLowerCase().includes(q) ||
        item.vendor_code?.toLowerCase().includes(q) ||
        item.vendor_name?.toLowerCase().includes(q)
    )
  }, [data, search])

  const handleOpenEdit = (item: any) => {
    setSelectedItem(item)
    setNewTaxInvoiceNo(item.tax_invoice_no || "")
    setVendorCode(item.vendor_code || "")
    setVendorName(item.vendor_name || "")
    setBranchNo(item.branch_no || 0)
    setIsEditOpen(true)
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await fetch(`/api/v1/tax/input-tax/${selectedItem?.tax_invoice_no}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: selectedItem?.branch_code || "00",
          tax_invoice_no: selectedItem?.tax_invoice_no,
          new_tax_invoice_no: newTaxInvoiceNo,
          vendor_code: vendorCode,
          vendor_name: vendorName,
          branch_no: branchNo,
        }),
      })
      if (res.ok) {
        setSuccessMessage(`แก้ไขข้อมูลใบกำกับภาษี ${selectedItem?.tax_invoice_no} เรียบร้อยแล้ว`)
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
              APM330C
            </span>
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              บันทึกแก้ไขรายละเอียดของใบกำกับภาษี (Online Update Vendor Code For Tax)
            </h1>
            <Badge variant="outline" className="text-[10px] text-slate-400 border-slate-300">
              ISZLIB/PURSRC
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
              onChange={(e) => setCompanyCode(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
            >
              <option value="77">77 — บจก. รวมถาวรพาณิชย์</option>
              <option value="99">99 — สำนักงานใหญ่ ระยอง</option>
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

          <div className="relative w-60">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขที่ใบกำกับ / ผู้ขาย..."
              className="h-8 pl-8 text-xs bg-slate-50 border-slate-200"
            />
          </div>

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

      {/* Table Area */}
      <div className="flex-1 overflow-auto p-4 bg-white dark:bg-slate-900">
        <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="hover:bg-transparent border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-12 text-center text-xs font-bold text-slate-700 py-1.5">ลำดับ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">เลขที่ใบกำกับภาษี (Tax Invoice No.)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">วันที่ใบกำกับ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">รหัสผู้ขาย</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">ชื่อผู้ขาย (Vendor Name)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">สาขาผู้ขาย</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">มูลค่าฐานภาษี</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ภาษีมูลค่าเพิ่ม (7%)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">แก้ไข (F5)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังดึงข้อมูลใบกำกับภาษีซื้อ (BIKPV1)...
                  </TableCell>
                </TableRow>
              ) : filteredData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-slate-400">
                    ไม่พบรายการใบกำกับภาษีซื้อในเดือน {month}
                  </TableCell>
                </TableRow>
              ) : (
                filteredData.map((item, idx) => (
                  <TableRow key={idx} className="h-8 border-b border-slate-100 hover:bg-rose-50/30">
                    <TableCell className="text-center text-xs font-mono text-slate-400 py-1">{idx + 1}</TableCell>
                    <TableCell className="text-xs font-mono font-bold text-red-700 dark:text-red-400 py-1">
                      {item.tax_invoice_no}
                    </TableCell>
                    <TableCell className="text-xs font-mono py-1">{item.tax_date}</TableCell>
                    <TableCell className="text-xs font-mono py-1">{item.vendor_code}</TableCell>
                    <TableCell className="text-xs font-medium py-1">{item.vendor_name}</TableCell>
                    <TableCell className="text-center text-xs font-mono py-1">
                      {item.branch_no ? String(item.branch_no).padStart(5, "0") : "00000"}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-right py-1">
                      ฿{formatCurrency(item.base_amount || 0)}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-right py-1 font-semibold text-rose-600">
                      ฿{formatCurrency(item.vat_amount || 0)}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(item)}
                        className="h-6 w-6 p-0 text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Edit Modal (APM330 SCRN03) */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border-slate-200">
          <DialogHeader className="border-b border-slate-100 pb-3">
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Edit3 className="h-5 w-5 text-rose-600" />
              แก้ไขรายละเอียดใบกำกับภาษี (APM330 SCRN03)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              แก้ไขเลขที่ใบกำกับภาษี, รหัสผู้ขาย, หรือเลขที่สาขา
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4 pt-2">
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-700 font-bold block mb-1">
                  เลขที่ใบกำกับภาษี (Tax Invoice No.) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={15}
                  value={newTaxInvoiceNo}
                  onChange={(e) => setNewTaxInvoiceNo(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono font-bold text-slate-900 focus:outline-rose-500"
                />
              </div>

              <div>
                <label className="text-slate-700 font-bold block mb-1">
                  รหัสผู้ขาย (Vendor Code) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={5}
                  value={vendorCode}
                  onChange={(e) => setVendorCode(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-slate-900 focus:outline-rose-500"
                />
              </div>

              <div>
                <label className="text-slate-700 font-bold block mb-1">ชื่อผู้ขาย (Vendor Name)</label>
                <input
                  type="text"
                  maxLength={42}
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-sans text-slate-900 focus:outline-rose-500"
                />
              </div>

              <div>
                <label className="text-slate-700 font-bold block mb-1">สาขาที่ (5 หลัก เช่น 00000 = สนญ.)</label>
                <input
                  type="number"
                  max={99999}
                  value={branchNo}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setBranchNo(parseInt(e.target.value) || 0)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-slate-900 focus:outline-rose-500"
                />
              </div>
            </div>

            <DialogFooter className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditOpen(false)}
                className="text-xs"
              >
                ยกเลิก (F12)
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                {submitting ? "กำลังบันทึก..." : "บันทึกการแก้ไข (Enter)"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
