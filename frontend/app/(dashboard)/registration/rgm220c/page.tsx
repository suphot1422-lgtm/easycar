"use client"

import { useState } from "react"
import {
  RegistrationReportView,
  RegistrationReportColumn,
  RegistrationFilterOption,
} from "../components/RegistrationReportView"
import {
  ChassisLookupModal,
  ChassisLookupItem,
  CustomerLookupModal,
  CustomerLookupItem,
} from "../components/RegistrationLookupModals"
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
import { Search, Printer, FileText, CheckCircle2, Car } from "lucide-react"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "100px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "รุ่นรถ", key: "model_code", width: "100px", align: "center" },
  { header: "ทะเบียนรถ", key: "plate_no", width: "110px", align: "center" },
  { header: "ค่าจดทะเบียน", key: "reg_fee", width: "110px", align: "right", format: "currency" },
  { header: "ค่าภาษีป้าย", key: "road_tax", width: "100px", align: "right", format: "currency" },
  { header: "ค่าบริการ", key: "service_fee", width: "100px", align: "right", format: "currency" },
  { header: "ยอดรวม (บาท)", key: "total_amount", width: "120px", align: "right", format: "currency" },
  { header: "วันที่จดทะเบียน", key: "reg_date", width: "95px", align: "center", format: "date" },
  { header: "สถานะ", key: "status", width: "100px", align: "center", format: "badge" },
]

const FILTER_OPTIONS: RegistrationFilterOption[] = [
  {
    label: "สถานะ",
    key: "status",
    options: [
      { label: "ทั้งหมด", value: "ALL" },
      { label: "จดทะเบียนแล้ว (C)", value: "C" },
      { label: "รอดำเนินการ (A)", value: "A" },
    ],
  },
]

export default function RGM220CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [openChassisModal, setOpenChassisModal] = useState(false)
  const [openCustomerModal, setOpenCustomerModal] = useState(false)
  const [selectedClearance, setSelectedClearance] = useState<any>(null)
  const [openVoucherModal, setOpenVoucherModal] = useState(false)

  // Form Fields (Rule 5: Clean initial state, no dummy data)
  const [customerCode, setCustomerCode] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [chassisNo, setChassisNo] = useState("")
  const [modelCode, setModelCode] = useState("")
  const [plateCat, setPlateCat] = useState("")
  const [plateNum, setPlateNum] = useState("")
  const [provinceCode, setProvinceCode] = useState("01")
  const [regFee, setRegFee] = useState<number>(0)
  const [roadTax, setRoadTax] = useState<number>(0)
  const [serviceFee, setServiceFee] = useState<number>(0)
  const [docDate, setDocDate] = useState("")
  const [expiryDate, setExpiryDate] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  // Auto total calculation
  const totalAmount = (regFee || 0) + (roadTax || 0) + (serviceFee || 0)

  const resetForm = () => {
    setCustomerCode("")
    setCustomerName("")
    setChassisNo("")
    setModelCode("")
    setPlateCat("")
    setPlateNum("")
    setProvinceCode("01")
    setRegFee(0)
    setRoadTax(0)
    setServiceFee(0)
    setDocDate("")
    setExpiryDate("")
  }

  // Chassis lookup select -> auto fill model & customer
  const handleSelectChassis = (item: ChassisLookupItem) => {
    setChassisNo(item.chassis_no)
    setModelCode(item.model_code)
    if (item.customer_code) {
      setCustomerCode(item.customer_code)
      setCustomerName(item.customer_name)
    }
  }

  // Customer lookup select
  const handleSelectCustomer = (cust: CustomerLookupItem) => {
    setCustomerCode(cust.customer_code)
    setCustomerName(cust.customer_name)
  }

  const handleSaveClearance = async () => {
    if (!customerCode.trim() || !chassisNo.trim() || !plateNum.trim()) {
      alert("กรุณากรอกรหัสลูกค้า เลขตัวถัง และเลขทะเบียนให้ครบถ้วน")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/registration/clearances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: "99",
          branch_code: "00",
          customer_code: customerCode.trim(),
          chassis_no: chassisNo.trim(),
          model_code: modelCode.trim() || "ISUZU",
          plate_category: plateCat.trim() || "1กข",
          plate_number: plateNum.trim(),
          province_code: provinceCode,
          reg_fee: regFee,
          road_tax: roadTax,
          service_fee: serviceFee,
          total_amount: totalAmount,
          doc_date: docDate.trim() || undefined,
          expiry_date: expiryDate.trim() || undefined,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกเคลียร์เงินทะเบียนสำเร็จ")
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

  // Double click row -> open clearance card
  const handleRowDoubleClick = (row: any) => {
    setSelectedClearance(row)
    setOpenVoucherModal(true)
  }

  const handlePrintClearance = () => {
    printElement("reg-clearance-voucher", "ใบแจ้งข้อมูลการจดทะเบียนรถยนต์ (RGM220)")
  }

  return (
    <>
      <RegistrationReportView
        key={refreshKey}
        programCode="RGM220C"
        programTitle="บันทึก/แก้ไข เคลียร์เงินทะเบียน"
        as400Source="ISZLIB/REGSRC/RGM220"
        endpoint="/api/v1/registration/clearances"
        columns={COLUMNS}
        filterOptions={FILTER_OPTIONS}
        amountKey="total_amount"
        sortKey="customer_code"
        actionButtonLabel="บันทึกเคลียร์เงิน (F1)"
        onActionClick={() => {
          resetForm()
          setOpenModal(true)
        }}
        onRowDoubleClick={handleRowDoubleClick}
      />

      {/* Chassis F4 Lookup Modal */}
      <ChassisLookupModal
        open={openChassisModal}
        onOpenChange={setOpenChassisModal}
        onSelect={handleSelectChassis}
      />

      {/* Customer F4 Lookup Modal */}
      <CustomerLookupModal
        open={openCustomerModal}
        onOpenChange={setOpenCustomerModal}
        onSelect={handleSelectCustomer}
      />

      {/* Clearance Entry Dialog */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-xl p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900">
          <DialogHeader className="px-5 py-3.5 bg-slate-900 text-white flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                RGM220
              </span>
              <DialogTitle className="text-sm font-bold text-white tracking-tight">
                บันทึกข้อมูลการจดทะเบียนและเคลียร์เงิน
              </DialogTitle>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">BIKAM7</span>
          </DialogHeader>

          <div className="p-5 space-y-3.5 text-xs max-h-[75vh] overflow-y-auto">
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

            {/* Chassis No with F4 Lookup (Driver Key) */}
            <div>
              <Label className="text-[11px] text-slate-700 font-semibold flex items-center justify-between">
                <span>หมายเลขตัวถัง / คัสซี (Chassis No.) <span className="text-red-500">*</span></span>
                <span className="text-[10px] text-slate-500 font-normal">กด F4 เพื่อค้นหารถ</span>
              </Label>
              <div className="flex gap-2 mt-1">
                <Input
                  value={chassisNo}
                  onChange={(e) => setChassisNo(e.target.value.toUpperCase())}
                  maxLength={25}
                  className="h-8 text-xs font-mono font-bold flex-1 bg-white border-slate-300"
                  autoFocus
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setOpenChassisModal(true)}
                  className="h-8 text-xs px-2.5 gap-1 border-slate-300"
                >
                  <Search className="w-3.5 h-3.5 text-slate-500" />
                  ค้นหารถ (F4)
                </Button>
              </div>
            </div>

            {/* Model and Customer Info (Locked attributes in bold dark red) */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] text-slate-700 font-semibold">รุ่นรถ (Model)</Label>
                <Input
                  value={modelCode}
                  onChange={(e) => setModelCode(e.target.value)}
                  maxLength={20}
                  className="h-8 text-xs font-mono font-bold mt-1 text-red-700 dark:text-red-400 bg-slate-50 border-slate-200"
                />
              </div>

              <div>
                <Label className="text-[11px] text-slate-700 font-semibold flex items-center justify-between">
                  <span>รหัสลูกค้า <span className="text-red-500">*</span></span>
                  <button
                    type="button"
                    onClick={() => setOpenCustomerModal(true)}
                    className="text-[10px] text-blue-600 hover:underline"
                  >
                    ค้นหา (F4)
                  </button>
                </Label>
                <Input
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value.toUpperCase())}
                  maxLength={7}
                  className="h-8 text-xs font-mono font-bold mt-1 bg-white border-slate-300"
                />
              </div>
            </div>

            {customerName && (
              <div className="px-2.5 py-1.5 bg-slate-100 rounded border border-slate-200 text-slate-800 text-xs font-medium">
                ลูกค้า: {customerName}
              </div>
            )}

            {/* License Plate Details */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="text-[11px] font-bold text-slate-700">ข้อมูลป้ายทะเบียนรถที่ได้รับ</div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-[11px] text-slate-600 font-medium">หมวดอักษร</Label>
                  <Input
                    value={plateCat}
                    onChange={(e) => setPlateCat(e.target.value)}
                    maxLength={3}
                    className="h-8 text-xs font-bold text-center mt-1 bg-white border-slate-300"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-slate-600 font-medium">เลขทะเบียน *</Label>
                  <Input
                    value={plateNum}
                    onChange={(e) => setPlateNum(e.target.value)}
                    maxLength={6}
                    className="h-8 text-xs font-mono font-bold text-center mt-1 bg-white border-slate-300"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-slate-600 font-medium">จังหวัด</Label>
                  <select
                    value={provinceCode}
                    onChange={(e) => setProvinceCode(e.target.value)}
                    className="h-8 w-full px-2 text-xs rounded border border-slate-300 bg-white mt-1"
                  >
                    <option value="01">01 — ระยอง</option>
                    <option value="02">02 — ชลบุรี</option>
                    <option value="10">10 — กรุงเทพมหานคร</option>
                    <option value="03">03 — จันทบุรี</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Date Fields with AS400DatePicker */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] text-slate-700 font-semibold">วันที่จดทะเบียน</Label>
                <div className="mt-1">
                  <AS400DatePicker
                    value={docDate}
                    onChange={setDocDate}
                    placeholder="DD/MM/YY"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              <div>
                <Label className="text-[11px] text-slate-700 font-semibold">วันหมดอายุภาษี</Label>
                <div className="mt-1">
                  <AS400DatePicker
                    value={expiryDate}
                    onChange={setExpiryDate}
                    placeholder="DD/MM/YY"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Expenses & Fees */}
            <div className="p-3 bg-emerald-50/60 rounded-lg border border-emerald-200 space-y-3">
              <div className="text-[11px] font-bold text-emerald-900">ค่าธรรมเนียมและการตัดเคลียร์เงิน</div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-[11px] text-slate-700 font-medium">ค่าจดทะเบียน</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={regFee}
                    onChange={(e) => setRegFee(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono text-right mt-1 bg-white border-slate-300"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-slate-700 font-medium">ค่าภาษีประจำปี</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={roadTax}
                    onChange={(e) => setRoadTax(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono text-right mt-1 bg-white border-slate-300"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-slate-700 font-medium">ค่าบริการ/อื่นๆ</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={serviceFee}
                    onChange={(e) => setServiceFee(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono text-right mt-1 bg-white border-slate-300"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-emerald-200 text-xs">
                <span className="font-semibold text-emerald-900">ยอดรวมทั้งสิ้น (Total Amount):</span>
                <span className="font-mono font-bold text-sm text-emerald-800">
                  {formatCurrency(totalAmount)} บาท
                </span>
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
              onClick={handleSaveClearance}
              disabled={submitting}
              className="h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              {submitting ? "กำลังบันทึก..." : "บันทึกเคลียร์เงิน (Enter)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Clearance Details / Voucher Modal */}
      {selectedClearance && (
        <Dialog open={openVoucherModal} onOpenChange={setOpenVoucherModal}>
          <DialogContent className="max-w-md p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900">
            <DialogHeader className="px-5 py-3 bg-slate-900 text-white flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-emerald-400" />
                <DialogTitle className="text-sm font-bold text-white">
                  ข้อมูลการจดทะเบียนรถยนต์ (Registration Detail)
                </DialogTitle>
              </div>
              <Badge variant="outline" className="text-emerald-400 border-emerald-400/40 font-mono text-[10px]">
                {selectedClearance.doc_no}
              </Badge>
            </DialogHeader>

            <div id="reg-clearance-voucher" className="p-5 text-xs space-y-3 bg-white">
              <div className="border-b border-slate-200 pb-2 text-center">
                <div className="font-bold text-sm text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                <div className="text-[11px] text-slate-500">สำนักงานใหญ่ (00)</div>
                <div className="font-semibold text-xs mt-1 text-emerald-800">
                  ใบแจ้งบันทึกการจดทะเบียนและตัดเงินทดรอง
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่เอกสาร:</span>
                  <span className="font-mono font-bold text-slate-900">{selectedClearance.doc_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่จดทะเบียน:</span>
                  <span className="font-mono text-slate-800">{selectedClearance.reg_date || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ป้ายทะเบียน:</span>
                  <span className="font-bold text-slate-900 bg-yellow-100 border border-yellow-300 px-2 py-0.5 rounded">
                    {selectedClearance.plate_no}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขตัวถัง:</span>
                  <span className="font-mono text-slate-800">{selectedClearance.chassis_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">รุ่นรถ:</span>
                  <span className="font-semibold text-slate-800">{selectedClearance.model_code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ลูกค้า:</span>
                  <span className="font-semibold text-slate-800">{selectedClearance.customer_name}</span>
                </div>
                <div className="border-t border-slate-200 pt-2 space-y-1">
                  <div className="flex justify-between text-slate-600">
                    <span>ค่าจดทะเบียน:</span>
                    <span className="font-mono">{formatCurrency(selectedClearance.reg_fee)} บาท</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>ค่าภาษีป้าย:</span>
                    <span className="font-mono">{formatCurrency(selectedClearance.road_tax)} บาท</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>ค่าบริการ:</span>
                    <span className="font-mono">{formatCurrency(selectedClearance.service_fee)} บาท</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm border-t border-slate-200 pt-1 text-emerald-800">
                    <span>ยอดรวมทั้งสิ้น:</span>
                    <span className="font-mono">{formatCurrency(selectedClearance.total_amount)} บาท</span>
                  </div>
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
                onClick={handlePrintClearance}
                className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                พิมพ์ใบแจ้งข้อมูล
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
