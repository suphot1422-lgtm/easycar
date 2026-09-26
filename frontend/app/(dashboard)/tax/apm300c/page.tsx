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
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function APM300CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("77")
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<any>(null)
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("")
  const [taxInvoiceDate, setTaxInvoiceDate] = useState("26/01/26")
  const [amount, setAmount] = useState<number>(0)
  const [vatAmount, setVatAmount] = useState<number>(0)
  const [actualVat, setActualVat] = useState<number>(0)
  const [submitting, setSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState("")

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/tax/undue-tax?company_code=${companyCode}`)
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
  }, [companyCode])

  const filteredData = useMemo(() => {
    if (!search.trim()) return data
    const q = search.toLowerCase()
    return data.filter(
      (item) =>
        item.delivery_no?.toLowerCase().includes(q) ||
        item.vendor_code?.toLowerCase().includes(q) ||
        item.vendor_name?.toLowerCase().includes(q)
    )
  }, [data, search])

  const handleOpenConvert = (item: any) => {
    setSelectedItem(item)
    setTaxInvoiceNo(`INV-${item.delivery_no || ""}`)
    setTaxInvoiceDate("26/01/26")
    const baseAmt = item.base_amount || 0
    const vatAmt = item.vat_amount || round(baseAmt * 0.07, 2)
    setAmount(baseAmt)
    setVatAmount(vatAmt)
    setActualVat(vatAmt)
    setIsModalOpen(true)
  }

  const round = (val: number, dec: number) => {
    const factor = Math.pow(10, dec)
    return Math.round(val * factor) / factor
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
          tax_invoice_no: taxInvoiceNo,
          tax_invoice_date: taxInvoiceDate,
          amount,
          vat_amount: vatAmount,
          actual_vat: actualVat,
        }),
      })
      if (res.ok) {
        setSuccessMessage(`เปลี่ยนใบแจ้งหนี้ ${selectedItem?.delivery_no} เป็นใบกำกับภาษี ${taxInvoiceNo} สำเร็จ`)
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
              onChange={(e) => setCompanyCode(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
            >
              <option value="77">77 — บจก. รวมถาวรพาณิชย์</option>
              <option value="99">99 — สำนักงานใหญ่ ระยอง</option>
            </select>
          </div>

          <div className="relative w-64">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขที่ใบส่งของ / ผู้ขาย..."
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
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">เลขที่ใบส่งของ (Delivery No.)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">วันที่เอกสาร</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">รหัสผู้ขาย</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5">ชื่อผู้ขาย (Vendor Name)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">มูลค่าสินค้า/บริการ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ภาษีมูลค่าเพิ่ม (7%)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-right">ยอดรวมสุทธิ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 py-1.5 text-center">การดำเนินการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังดึงข้อมูลใบส่งของรอแปลงเป็นใบกำกับภาษี...
                  </TableCell>
                </TableRow>
              ) : filteredData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-slate-400">
                    ไม่พบรายการใบส่งของที่รอเปลี่ยนเป็นใบกำกับภาษี
                  </TableCell>
                </TableRow>
              ) : (
                filteredData.map((item, idx) => (
                  <TableRow key={idx} className="h-8 border-b border-slate-100 hover:bg-rose-50/30">
                    <TableCell className="text-center text-xs font-mono text-slate-400 py-1">{idx + 1}</TableCell>
                    <TableCell className="text-xs font-mono font-bold text-red-700 dark:text-red-400 py-1">
                      {item.delivery_no}
                    </TableCell>
                    <TableCell className="text-xs font-mono py-1">{item.doc_date}</TableCell>
                    <TableCell className="text-xs font-mono py-1">{item.vendor_code}</TableCell>
                    <TableCell className="text-xs font-medium py-1">{item.vendor_name}</TableCell>
                    <TableCell className="text-xs font-mono text-right py-1">
                      ฿{formatCurrency(item.base_amount || 0)}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-right py-1 font-semibold text-rose-600">
                      ฿{formatCurrency(item.vat_amount || 0)}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-right py-1 font-bold text-emerald-700">
                      ฿{formatCurrency(item.total_amount || 0)}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Button
                        size="sm"
                        onClick={() => handleOpenConvert(item)}
                        className="h-6 text-[11px] px-2 bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
                      >
                        <FileCheck className="h-3 w-3 mr-1" />
                        เปลี่ยนเป็นใบกำกับภาษี
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Modal Dialog for APM300C Conversion */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-lg bg-white dark:bg-slate-900 border-slate-200">
          <DialogHeader className="border-b border-slate-100 pb-3">
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileCheck className="h-5 w-5 text-rose-600" />
              บันทึกเปลี่ยนใบแจ้งหนี้เป็นใบกำกับภาษี (SCRN03)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              กำหนดเลขที่ใบกำกับภาษีจริง และวันที่ตามที่ระบุในใบกำกับภาษีของผู้ขาย
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-500 block mb-1">เลขที่ใบส่งของเดิม (Delivery No.)</label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={selectedItem?.delivery_no || ""}
                  className="w-full bg-slate-100 border border-slate-300 rounded px-2.5 py-1.5 font-mono text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div>
                <label className="text-slate-500 block mb-1">รหัสผู้ขาย (Vendor Code)</label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={`${selectedItem?.vendor_code || ""} — ${selectedItem?.vendor_name || ""}`}
                  className="w-full bg-slate-100 border border-slate-300 rounded px-2.5 py-1.5 font-sans text-slate-700 text-xs truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-700 font-bold block mb-1">
                  เลขที่ใบกำกับภาษีใหม่ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={15}
                  value={taxInvoiceNo}
                  onChange={(e) => setTaxInvoiceNo(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono font-bold text-slate-900 focus:outline-rose-500"
                />
              </div>
              <div>
                <label className="text-slate-700 font-bold block mb-1">
                  วันที่ใบกำกับภาษี (DD/MM/YY) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={8}
                  value={taxInvoiceDate}
                  onChange={(e) => setTaxInvoiceDate(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-slate-900 focus:outline-rose-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-slate-700 font-bold block mb-1">มูลค่าฐานภาษี</label>
                <input
                  type="number"
                  step="0.01"
                  value={amount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => handleAmountChange(parseFloat(e.target.value) || 0)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-right text-slate-900"
                />
              </div>
              <div>
                <label className="text-slate-700 font-bold block mb-1">ภาษี 7% (คำนวณ)</label>
                <input
                  type="number"
                  step="0.01"
                  value={vatAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setVatAmount(parseFloat(e.target.value) || 0)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-right text-rose-600 font-bold"
                />
              </div>
              <div>
                <label className="text-slate-700 font-bold block mb-1">ภาษีจริง (Actual VAT)</label>
                <input
                  type="number"
                  step="0.01"
                  value={actualVat}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setActualVat(parseFloat(e.target.value) || 0)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-right text-rose-700 font-bold"
                />
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded p-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">ยอดรวมสุทธิทั้งสิ้น:</span>
              <span className="text-sm font-bold font-mono text-emerald-700">
                ฿{formatCurrency(round(amount + actualVat, 2))}
              </span>
            </div>

            <DialogFooter className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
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
                {submitting ? "กำลังบันทึก..." : "ยืนยันเปลี่ยนเป็นใบกำกับภาษี (Enter)"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
