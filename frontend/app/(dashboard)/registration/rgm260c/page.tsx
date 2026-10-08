"use client"

import { useState } from "react"
import { RegistrationReportView, RegistrationReportColumn, RegistrationFilterOption } from "../components/RegistrationReportView"
import { CustomerLookupModal, CustomerLookupItem } from "../components/RegistrationLookupModals"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { printElement } from "@/lib/print-utils"
import { formatCurrency, cn } from "@/lib/utils"
import { Search, Printer, FileText, CheckCircle2 } from "lucide-react"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "100px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขที่อ้างอิง", key: "ref_invoice_no", width: "130px", align: "center" },
  { header: "วันที่รับเงิน", key: "receipt_date", width: "95px", align: "center", format: "date" },
  { header: "ประเภทชำระ", key: "payment_type_name", width: "95px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "70px", align: "center" },
  { header: "เลขที่เช็ค", key: "cheque_no", width: "100px", align: "center" },
  { header: "ยอดเงิน (บาท)", key: "amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "95px", align: "center", format: "badge" },
]

const FILTER_OPTIONS: RegistrationFilterOption[] = [
  {
    label: "ประเภทชำระ",
    key: "payment_type",
    options: [
      { label: "ทั้งหมด", value: "ALL" },
      { label: "เงินสด (L)", value: "L" },
      { label: "เช็ค (C)", value: "C" },
      { label: "โอนเงิน (T)", value: "T" },
    ],
  },
]

export default function RGM260CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [openCustomerModal, setOpenCustomerModal] = useState(false)
  const [selectedVoucher, setSelectedVoucher] = useState<any>(null)
  const [openVoucherModal, setOpenVoucherModal] = useState(false)

  // Form Fields
  const [customerCode, setCustomerCode] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [refDocNo, setRefDocNo] = useState("")
  const [paymentDate, setPaymentDate] = useState("")
  const [amount, setAmount] = useState<number>(0)
  const [paymentType, setPaymentType] = useState("L")
  const [bankCode, setBankCode] = useState("SSR")
  const [chequeNo, setChequeNo] = useState("")
  const [notes, setNotes] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  // Auto-lookup customer name on blur
  const handleCustomerBlur = async () => {
    if (!customerCode.trim()) {
      setCustomerName("")
      return
    }
    try {
      const res = await fetch(`/api/v1/registration/lookups/customers?q=${encodeURIComponent(customerCode.trim())}`)
      if (res.ok) {
        const data = await res.json()
        const match = data.items?.find((i: any) => i.customer_code === customerCode.trim())
        if (match) {
          setCustomerName(match.customer_name)
        } else if (data.items?.length > 0) {
          setCustomerName(data.items[0].customer_name)
        }
      }
    } catch {
      // Ignore lookup error on blur
    }
  }

  const handleSelectCustomer = (cust: CustomerLookupItem) => {
    setCustomerCode(cust.customer_code)
    setCustomerName(cust.customer_name)
  }

  const resetForm = () => {
    setCustomerCode("")
    setCustomerName("")
    setRefDocNo("")
    setPaymentDate("")
    setAmount(0)
    setPaymentType("L")
    setBankCode("SSR")
    setChequeNo("")
    setNotes("")
  }

  const handleSavePayment = async () => {
    if (!customerCode.trim() || !refDocNo.trim() || amount <= 0) {
      alert("กรุณากรอกรหัสลูกค้า เลขที่อ้างอิง และจำนวนเงินที่ถูกต้อง")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/registration/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: "99",
          branch_code: "00",
          customer_code: customerCode.trim(),
          ref_doc_no: refDocNo.trim(),
          payment_date: paymentDate.trim() || undefined,
          amount,
          payment_type: paymentType,
          bank_code: bankCode.trim(),
          cheque_no: chequeNo.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกเงินรับแทนทะเบียนสำเร็จ")
        setOpenModal(false)
        resetForm()
        setRefreshKey((k) => k + 1)
      } else {
        alert("เกิดข้อผิดพลาดในการบันทึก")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อ")
    } finally {
      setSubmitting(false)
    }
  }

  // Double click row -> open voucher preview
  const handleRowDoubleClick = (row: any) => {
    setSelectedVoucher(row)
    setOpenVoucherModal(true)
  }

  const handlePrintVoucher = () => {
    printElement("reg-payment-voucher", "ใบสำคัญรับเงินแทนค่าทะเบียน (RGM260)")
  }

  return (
    <>
      <RegistrationReportView
        key={refreshKey}
        programCode="RGM260C"
        programTitle="บันทึก/แก้ไข เงินรับแทนทะเบียน"
        as400Source="ISZLIB/REGSRC/RGM260"
        endpoint="/api/v1/registration/payments"
        columns={COLUMNS}
        filterOptions={FILTER_OPTIONS}
        amountKey="amount"
        actionButtonLabel="บันทึกเงินรับแทน (F1)"
        onActionClick={() => {
          resetForm()
          setOpenModal(true)
        }}
        onRowDoubleClick={handleRowDoubleClick}
      />

      {/* Customer F4 Lookup Modal */}
      <CustomerLookupModal
        open={openCustomerModal}
        onOpenChange={setOpenCustomerModal}
        onSelect={handleSelectCustomer}
      />

      {/* Payment Entry Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent
          showClose={true}
          className="max-w-lg p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900"
        >
          <DialogHeader className="px-5 py-3.5 bg-slate-900 text-white flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                RGM260
              </span>
              <DialogTitle className="text-sm font-bold text-white tracking-tight">
                บันทึกเงินรับแทนงานทะเบียน
              </DialogTitle>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">BIKAM5</span>
          </DialogHeader>

          <div className="p-5 space-y-3.5 text-xs">
            {/* Company & Branch Standard (Rule 5: No isolated numbers) */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              <div>
                <Label className="text-[11px] text-slate-500 font-semibold">บริษัท (Company)</Label>
                <div className="font-bold text-slate-800 text-xs mt-0.5">
                  99 — บ.ระยองอีซูซุเซลส์ จก.
                </div>
              </div>
              <div>
                <Label className="text-[11px] text-slate-500 font-semibold">สาขา (Branch)</Label>
                <div className="font-bold text-slate-800 text-xs mt-0.5">
                  00 — สำนักงานใหญ่
                </div>
              </div>
            </div>

            {/* Customer Code with F4 Lookup & Auto-fill */}
            <div>
              <Label className="text-[11px] text-slate-700 font-semibold flex items-center justify-between">
                <span>รหัสลูกค้า <span className="text-red-500">*</span></span>
                <span className="text-[10px] text-slate-500 font-normal">กด F4 หรือคลิกปุ่มค้นหา</span>
              </Label>
              <div className="flex gap-2 mt-1">
                <Input
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value.toUpperCase())}
                  onBlur={handleCustomerBlur}
                  maxLength={7}
                  className="h-8 text-xs font-mono font-bold w-36 bg-white border-slate-300"
                  autoFocus
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setOpenCustomerModal(true)}
                  className="h-8 text-xs px-2.5 gap-1 border-slate-300"
                >
                  <Search className="w-3.5 h-3.5 text-slate-500" />
                  ค้นหา (F4)
                </Button>
                <div className="flex-1 h-8 px-2.5 flex items-center bg-slate-100 border border-slate-200 rounded text-slate-700 text-xs font-medium truncate">
                  {customerName || "กรุณาระบุรหัสลูกค้า"}
                </div>
              </div>
            </div>

            {/* Ref Doc & Payment Date */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] text-slate-700 font-semibold">
                  เลขที่อ้างอิง / ใบจอง <span className="text-red-500">*</span>
                </Label>
                <Input
                  value={refDocNo}
                  onChange={(e) => setRefDocNo(e.target.value)}
                  maxLength={30}
                  className="h-8 text-xs font-mono mt-1 bg-white border-slate-300"
                />
              </div>

              <div>
                <Label className="text-[11px] text-slate-700 font-semibold">
                  วันที่รับเงิน
                </Label>
                <div className="mt-1">
                  <AS400DatePicker
                    value={paymentDate}
                    onChange={setPaymentDate}
                    placeholder="DD/MM/YY"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Payment Method & Amount */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] text-slate-700 font-semibold">
                  วิธีการชำระ
                </Label>
                <select
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value)}
                  className="h-8 w-full px-2 text-xs rounded border border-slate-300 bg-white mt-1"
                >
                  <option value="L">เงินสด (L)</option>
                  <option value="C">เช็ค (C)</option>
                  <option value="T">โอนเงิน (T)</option>
                </select>
              </div>

              <div>
                <Label className="text-[11px] text-slate-700 font-semibold">
                  จำนวนเงิน (บาท) <span className="text-red-500">*</span>
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => e.target.select()}
                  className="h-8 text-xs font-mono text-right font-bold text-emerald-700 mt-1 bg-white border-slate-300"
                />
              </div>
            </div>

            {/* Cheque / Bank Details if applicable */}
            {paymentType === "C" && (
              <div className="grid grid-cols-2 gap-3 p-3 bg-purple-50/60 rounded-lg border border-purple-200">
                <div>
                  <Label className="text-[11px] text-slate-700 font-semibold">ธนาคาร</Label>
                  <Input
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value.toUpperCase())}
                    maxLength={3}
                    className="h-8 text-xs font-mono mt-1 bg-white border-purple-300"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-slate-700 font-semibold">เลขที่เช็ค</Label>
                  <Input
                    value={chequeNo}
                    onChange={(e) => setChequeNo(e.target.value)}
                    maxLength={10}
                    className="h-8 text-xs font-mono mt-1 bg-white border-purple-300"
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpenModal(false)}
              className="h-8 text-xs border-slate-300"
            >
              ยกเลิก (F12)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSavePayment}
              disabled={submitting}
              className="h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              {submitting ? "กำลังบันทึก..." : "บันทึกรับเงิน (Enter)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt Voucher Preview Modal */}
      {selectedVoucher && (
        <Dialog open={openVoucherModal} onOpenChange={setOpenVoucherModal}>
          <DialogContent className="max-w-md p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900">
            <DialogHeader className="px-5 py-3 bg-slate-900 text-white flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" />
                <DialogTitle className="text-sm font-bold text-white">
                  ใบสำคัญรับเงินแทนทะเบียน (Voucher Preview)
                </DialogTitle>
              </div>
              <Badge variant="outline" className="text-emerald-400 border-emerald-400/40 font-mono text-[10px]">
                {selectedVoucher.doc_no}
              </Badge>
            </DialogHeader>

            <div id="reg-payment-voucher" className="p-5 text-xs space-y-3 bg-white">
              <div className="border-b border-slate-200 pb-2 text-center">
                <div className="font-bold text-sm text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                <div className="text-[11px] text-slate-500">สำนักงานใหญ่ (00)</div>
                <div className="font-semibold text-xs mt-1 text-emerald-800">
                  ใบรับเงินแทนค่าทะเบียนรถยนต์
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่เอกสาร:</span>
                  <span className="font-mono font-bold text-slate-900">{selectedVoucher.doc_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่รับเงิน:</span>
                  <span className="font-mono text-slate-800">{selectedVoucher.receipt_date || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">รหัสลูกค้า:</span>
                  <span className="font-mono font-bold text-slate-900">{selectedVoucher.customer_code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ชื่อลูกค้า:</span>
                  <span className="font-semibold text-slate-800">{selectedVoucher.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่อ้างอิง:</span>
                  <span className="font-mono text-slate-800">{selectedVoucher.ref_invoice_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ประเภทการชำระ:</span>
                  <span className="font-semibold text-slate-800">{selectedVoucher.payment_type_name}</span>
                </div>
                {selectedVoucher.cheque_no && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">เลขที่เช็ค:</span>
                    <span className="font-mono text-slate-800">{selectedVoucher.cheque_no}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-sm">
                  <span>ยอดเงินที่ได้รับ:</span>
                  <span className="font-mono text-emerald-700">{formatCurrency(selectedVoucher.amount)} บาท</span>
                </div>
              </div>
            </div>

            <DialogFooter className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpenVoucherModal(false)}
                className="h-8 text-xs border-slate-300"
              >
                ปิด
              </Button>
              <Button
                size="sm"
                onClick={handlePrintVoucher}
                className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                พิมพ์ใบสำคัญ
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
