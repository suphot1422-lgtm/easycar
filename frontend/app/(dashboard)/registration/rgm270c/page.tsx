"use client"

import { useState } from "react"
import {
  RegistrationReportView,
  RegistrationReportColumn,
  RegistrationFilterOption,
} from "../components/RegistrationReportView"
import { ChequeLookupModal, ChequeLookupItem } from "../components/RegistrationLookupModals"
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
import { Search, Printer, FileText, CheckCircle2, CreditCard } from "lucide-react"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "เลขที่เช็ค", key: "cheque_no", width: "110px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "80px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "วันที่เช็ค", key: "cheque_date", width: "95px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date", width: "95px", align: "center", format: "date" },
  { header: "จำนวนเงิน (บาท)", key: "amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "105px", align: "center", format: "badge" },
]

const FILTER_OPTIONS: RegistrationFilterOption[] = [
  {
    label: "ธนาคาร",
    key: "bank_code",
    options: [
      { label: "ทั้งหมด", value: "ALL" },
      { label: "SCB — ไทยพาณิชย์", value: "SCB" },
      { label: "BBL — กรุงเทพ", value: "BBL" },
      { label: "KBANK — กสิกรไทย", value: "KBANK" },
      { label: "KTB — กรุงไทย", value: "KTB" },
      { label: "TTB — ทหารไทยธนชาต", value: "TTB" },
      { label: "BAY — กรุงศรีอยุธยา", value: "BAY" },
    ],
  },
]

export default function RGM270CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [openChequeModal, setOpenChequeModal] = useState(false)
  const [selectedCheque, setSelectedCheque] = useState<any>(null)
  const [openVoucherModal, setOpenVoucherModal] = useState(false)

  // Form Fields
  const [chequeNo, setChequeNo] = useState("")
  const [bankCode, setBankCode] = useState("SCB")
  const [customerName, setCustomerName] = useState("")
  const [customerCode, setCustomerCode] = useState("")
  const [chequeAmount, setChequeAmount] = useState<number>(0)
  const [clearDate, setClearDate] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  // Cheque lookup select
  const handleSelectCheque = (chq: ChequeLookupItem) => {
    setChequeNo(chq.cheque_no)
    setBankCode(chq.bank_code || "SCB")
    setCustomerCode(chq.customer_code)
    setCustomerName(chq.customer_name)
    setChequeAmount(chq.amount)
    setClearDate(chq.due_date || "")
  }

  const handleClearCheque = async () => {
    if (!chequeNo.trim()) {
      alert("กรุณาระบุเลขที่เช็คที่ต้องการหักบัญชี")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/registration/cheques/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cheque_no: chequeNo.trim(),
          clear_date: clearDate.trim() || undefined,
          bank_code: bankCode.trim(),
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกหักบัญชีเช็คสำเร็จ")
        setOpenModal(false)
        setSelectedCheque(null)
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

  // Double click row -> open preview card
  const handleRowDoubleClick = (row: any) => {
    setSelectedCheque(row)
    setOpenVoucherModal(true)
  }

  const handlePrintVoucher = () => {
    printElement("reg-cheque-voucher", "ใบแจ้งข้อมูลการหักบัญชีเช็ค (RGM270)")
  }

  return (
    <>
      <RegistrationReportView
        key={refreshKey}
        programCode="RGM270C"
        programTitle="บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค"
        as400Source="ISZLIB/REGSRC/RGM270"
        endpoint="/api/v1/registration/cheques"
        columns={COLUMNS}
        filterOptions={FILTER_OPTIONS}
        amountKey="amount"
        sortKey="customer_code"
        actionButtonLabel="บันทึกหักบัญชีเช็ค (F1)"
        onActionClick={() => {
          setSelectedCheque(null)
          setChequeNo("")
          setBankCode("SCB")
          setCustomerCode("")
          setCustomerName("")
          setChequeAmount(0)
          setClearDate("")
          setOpenModal(true)
        }}
        onRowClick={(row) => {
          setSelectedCheque(row)
          setChequeNo(row.cheque_no || "")
          setBankCode(row.bank_code || "SCB")
          setCustomerCode(row.customer_code || "")
          setCustomerName(row.customer_name || "")
          setChequeAmount(Number(row.amount) || 0)
          setClearDate(row.due_date || "")
        }}
        onRowDoubleClick={handleRowDoubleClick}
      />

      {/* Cheque F4 Lookup Modal */}
      <ChequeLookupModal
        open={openChequeModal}
        onOpenChange={setOpenChequeModal}
        onSelect={handleSelectCheque}
      />

      {/* Cheque Clearance Dialog */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900">
          <DialogHeader className="px-5 py-3.5 bg-slate-900 text-white flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold bg-purple-100 text-purple-800 px-2 py-0.5 rounded">
                RGM270
              </span>
              <DialogTitle className="text-sm font-bold text-white tracking-tight">
                บันทึกหักบัญชีธนาคารตามเลขที่เช็ค
              </DialogTitle>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">BIKRT7</span>
          </DialogHeader>

          <div className="p-5 space-y-3.5 text-xs">
            {/* Company & Branch Standard */}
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

            {/* Cheque No with F4 Lookup */}
            <div>
              <Label className="text-[11px] text-slate-700 font-semibold flex items-center justify-between">
                <span>เลขที่เช็ค (Cheque No.) <span className="text-red-500">*</span></span>
                <span className="text-[10px] text-slate-500 font-normal">กด F4 หรือคลิกปุ่มค้นหา</span>
              </Label>
              <div className="flex gap-2 mt-1">
                <Input
                  value={chequeNo}
                  onChange={(e) => setChequeNo(e.target.value)}
                  maxLength={10}
                  className="h-8 text-xs font-mono font-bold flex-1 bg-white border-slate-300"
                  autoFocus
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setOpenChequeModal(true)}
                  className="h-8 text-xs px-2.5 gap-1 border-slate-300"
                >
                  <Search className="w-3.5 h-3.5 text-slate-500" />
                  ค้นหาเช็ค (F4)
                </Button>
              </div>
            </div>

            {/* Cheque Details Display (Locked attributes in dark red font) */}
            {customerName && (
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">ลูกค้า:</span>
                  <span className="font-semibold text-slate-800">{customerName} ({customerCode})</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">ยอดเงินตามเช็ค:</span>
                  <span className="font-mono font-bold text-sm text-red-700 dark:text-red-400">
                    {formatCurrency(chequeAmount)} บาท
                  </span>
                </div>
              </div>
            )}

            {/* Bank and Clearance Date */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] text-slate-700 font-semibold">ธนาคาร</Label>
                <select
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  className="h-8 w-full px-2 text-xs rounded border border-slate-300 bg-white mt-1 font-mono"
                >
                  <option value="SCB">SCB — ไทยพาณิชย์</option>
                  <option value="BBL">BBL — กรุงเทพ</option>
                  <option value="KBANK">KBANK — กสิกรไทย</option>
                  <option value="KTB">KTB — กรุงไทย</option>
                  <option value="TTB">TTB — ทหารไทยธนชาต</option>
                  <option value="BAY">BAY — กรุงศรีอยุธยา</option>
                </select>
              </div>

              <div>
                <Label className="text-[11px] text-slate-700 font-semibold">วันที่หักบัญชี</Label>
                <div className="mt-1">
                  <AS400DatePicker
                    value={clearDate}
                    onChange={setClearDate}
                    placeholder="DD/MM/YY"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>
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
              onClick={handleClearCheque}
              disabled={submitting}
              className="h-8 text-xs bg-purple-700 hover:bg-purple-800 text-white"
            >
              {submitting ? "กำลังบันทึก..." : "ยืนยันหักบัญชี (Enter)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cheque Voucher Details Modal */}
      {selectedCheque && (
        <Dialog open={openVoucherModal} onOpenChange={setOpenVoucherModal}>
          <DialogContent className="max-w-md p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900">
            <DialogHeader className="px-5 py-3 bg-slate-900 text-white flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-purple-400" />
                <DialogTitle className="text-sm font-bold text-white">
                  ข้อมูลเช็คหักบัญชีธนาคาร (Cheque Voucher)
                </DialogTitle>
              </div>
              <Badge variant="outline" className="text-purple-400 border-purple-400/40 font-mono text-[10px]">
                {selectedCheque.cheque_no}
              </Badge>
            </DialogHeader>

            <div id="reg-cheque-voucher" className="p-5 text-xs space-y-3 bg-white">
              <div className="border-b border-slate-200 pb-2 text-center">
                <div className="font-bold text-sm text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                <div className="text-[11px] text-slate-500">สำนักงานใหญ่ (00)</div>
                <div className="font-semibold text-xs mt-1 text-purple-800">
                  ใบสำคัญหักบัญชีเช็คเงินทดรองจ่ายงานทะเบียน
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่เช็ค:</span>
                  <span className="font-mono font-bold text-slate-900">{selectedCheque.cheque_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ธนาคาร:</span>
                  <span className="font-semibold text-slate-800">{selectedCheque.bank_code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ลูกค้า:</span>
                  <span className="font-semibold text-slate-800">{selectedCheque.customer_name} ({selectedCheque.customer_code})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่เช็ค:</span>
                  <span className="font-mono text-slate-800">{selectedCheque.cheque_date || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันครบกำหนด:</span>
                  <span className="font-mono text-slate-800">{selectedCheque.due_date || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">สถานะ:</span>
                  <Badge variant="outline" className={cn("text-[10px]", selectedCheque.status === "หักบัญชีแล้ว" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200")}>
                    {selectedCheque.status}
                  </Badge>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-sm">
                  <span>ยอดเงินตามเช็ค:</span>
                  <span className="font-mono text-purple-700">{formatCurrency(selectedCheque.amount)} บาท</span>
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
