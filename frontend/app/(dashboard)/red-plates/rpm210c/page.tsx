"use client"

import { useState } from "react"
import { RedPlatesReportView, RedPlateReportColumn } from "../components/RedPlatesReportView"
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
import { Search } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  CustomerLookupModal,
  CustomerLookupItem,
  ChassisLookupModal,
  ChassisLookupItem,
  PlateLookupModal,
  AvailablePlateLookupItem,
  RedPlateVoucherModal,
} from "../components/RedPlatesLookupModals"

const COLUMNS: RedPlateReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "100px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "ใบสั่งขาย", key: "order_no", width: "100px", align: "center" },
  { header: "วันที่รับมัดจำ", key: "deposit_date", width: "105px", align: "center", format: "date" },
  { header: "วิธีชำระ", key: "payment_type_name", width: "95px", align: "center" },
  { header: "เช็ค/ธนาคาร", key: "cheque_no", width: "120px", align: "center" },
  { header: "เงินมัดจำ", key: "amount", width: "120px", align: "right", format: "currency" },
  { header: "คงเหลือ", key: "balance_amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "130px", align: "center", format: "badge" },
]

export default function RPM210CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [customerCode, setCustomerCode] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [chassisNo, setChassisNo] = useState("")
  const [redPlateNo, setRedPlateNo] = useState("")
  const [orderNo, setOrderNo] = useState("")
  const [depositDate, setDepositDate] = useState("")
  const [amount, setAmount] = useState<number>(3000)
  const [paymentType, setPaymentType] = useState("L")
  const [bankCode, setBankCode] = useState("SSR")
  const [chequeNo, setChequeNo] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  // F4 Lookup Modals State
  const [custModalOpen, setCustModalOpen] = useState(false)
  const [chassisModalOpen, setChassisModalOpen] = useState(false)
  const [plateModalOpen, setPlateModalOpen] = useState(false)

  // Voucher Preview Modal State (Double Click)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [selectedVoucherItem, setSelectedVoucherItem] = useState<any | null>(null)

  // 2-Way Driver Key Lookup onBlur for Customer
  const handleCustomerBlur = async () => {
    if (!customerCode.trim()) return
    try {
      const res = await fetch(`/api/v1/red-plates/lookup/customers?search=${encodeURIComponent(customerCode.trim())}&limit=1`)
      if (res.ok) {
        const data = await res.json()
        if (data.items && data.items.length > 0) {
          setCustomerName(data.items[0].customer_name)
        }
      }
    } catch (e) {
      console.error("Auto lookup customer error:", e)
    }
  }

  const handleSelectCustomer = (c: CustomerLookupItem) => {
    setCustomerCode(c.customer_code)
    setCustomerName(c.customer_name)
  }

  const handleSelectChassis = (ch: ChassisLookupItem) => {
    setChassisNo(ch.chassis_no)
    if (ch.customer_code && !customerCode) {
      setCustomerCode(ch.customer_code)
      setCustomerName(ch.customer_name)
    }
  }

  const handleSelectPlate = (p: AvailablePlateLookupItem) => {
    setRedPlateNo(p.full_plate)
    if (p.deposit_amount > 0) {
      setAmount(p.deposit_amount)
    }
  }

  const handleSave = async () => {
    if (!customerCode.trim()) {
      alert("กรุณาระบุรหัสลูกค้า")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/red-plates/deposits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: "99",
          branch_code: "00",
          customer_code: customerCode.trim(),
          order_no: orderNo.trim() || "0",
          chassis_no: chassisNo.trim(),
          deposit_date: depositDate.trim() || undefined,
          amount: Number(amount) || 0,
          payment_type: paymentType,
          bank_code: bankCode.trim(),
          cheque_no: chequeNo.trim() || null,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกรับเงินมัดจำสำเร็จ")
        setOpenModal(false)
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

  const handleOpenAdd = () => {
    setCustomerCode("")
    setCustomerName("")
    setChassisNo("")
    setRedPlateNo("")
    setOrderNo("")
    setDepositDate("")
    setAmount(3000)
    setPaymentType("L")
    setBankCode("SSR")
    setChequeNo("")
    setOpenModal(true)
  }

  // Row double-click opens Deposit Receipt Voucher Modal with print button
  const handleRowDoubleClick = (item: any) => {
    setSelectedVoucherItem(item)
    setVoucherModalOpen(true)
  }

  return (
    <>
      <RedPlatesReportView
        key={refreshKey}
        programCode="RPM210C"
        programTitle="บันทึก/แก้ไข รับเงินมัดจำป้ายแดง"
        as400Source="ISZLIB/REDSRC/RPM210"
        endpoint="/api/v1/red-plates/deposits"
        columns={COLUMNS}
        sortKey="customer_code"
        amountKey="amount"
        actionButtonLabel="รับเงินมัดจำใหม่ (F6)"
        onActionClick={handleOpenAdd}
        onRowDoubleClick={handleRowDoubleClick}
        filterOptions={[
          {
            label: "วิธีชำระ",
            key: "payment_type",
            options: [
              { label: "ทั้งหมด", value: "ALL" },
              { label: "เงินสด", value: "L" },
              { label: "เช็ค", value: "C" },
              { label: "โอนเงิน", value: "T" },
            ],
          },
        ]}
      />

      {/* Add Deposit Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-lg bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge className="bg-blue-600 text-white text-xs font-mono font-bold px-2 py-0.5">
                  RPM210
                </Badge>
                <DialogTitle className="text-base font-bold text-slate-900">
                  บันทึกรับเงินมัดจำป้ายแดง
                </DialogTitle>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                Blueprint: REDSRC/RPM210S
              </span>
            </div>
          </DialogHeader>

          <div className="p-4 space-y-3.5">
            {/* Company & Branch Standard Banner */}
            <div className="p-2 bg-slate-50 border border-slate-200 rounded text-xs flex justify-between items-center">
              <span className="text-slate-500 font-medium">บริษัท & สาขา:</span>
              <span className="font-semibold text-slate-800">
                99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
              </span>
            </div>

            {/* Customer Code with F4 Search & Auto-lookup */}
            <div>
              <Label className="text-xs font-semibold text-slate-700 flex justify-between items-center">
                <span>รหัสลูกค้า (Customer Code) *</span>
                <span className="text-[10px] text-blue-600 font-mono">[F4 ค้นหาลูกค้า]</span>
              </Label>
              <div className="flex gap-1.5 mt-1">
                <Input
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value)}
                  onBlur={handleCustomerBlur}
                  maxLength={7}
                  placeholder="พิมพ์รหัสลูกค้า..."
                  className="font-mono text-sm h-8 w-36 uppercase font-bold"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCustModalOpen(true)}
                  className="h-8 px-2.5 text-xs border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700"
                >
                  <Search className="w-3.5 h-3.5 mr-1 text-blue-600" />
                  ค้นหา F4
                </Button>
                <Input
                  value={customerName}
                  readOnly
                  disabled
                  placeholder="ชื่อลูกค้าจะแสดงที่นี่โดยอัตโนมัติ"
                  className="text-xs h-8 flex-1 text-red-700 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
            </div>

            {/* Chassis No & Red Plate F4 */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700 flex justify-between items-center">
                  <span>เลขตัวถัง (Chassis No)</span>
                  <span className="text-[10px] text-blue-600 font-mono">[F4]</span>
                </Label>
                <div className="flex gap-1 mt-1">
                  <Input
                    value={chassisNo}
                    onChange={(e) => setChassisNo(e.target.value)}
                    maxLength={20}
                    placeholder="เลขคัสซี..."
                    className="font-mono text-xs h-8 uppercase flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setChassisModalOpen(true)}
                    className="h-8 px-2 border-slate-300"
                  >
                    <Search className="w-3 h-3 text-amber-600" />
                  </Button>
                </div>
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700 flex justify-between items-center">
                  <span>เลือกป้ายแดง (Red Plate)</span>
                  <span className="text-[10px] text-blue-600 font-mono">[F4]</span>
                </Label>
                <div className="flex gap-1 mt-1">
                  <Input
                    value={redPlateNo}
                    onChange={(e) => setRedPlateNo(e.target.value)}
                    placeholder="เลือกป้ายแดง..."
                    className="font-mono text-xs h-8 flex-1 font-bold text-red-700"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPlateModalOpen(true)}
                    className="h-8 px-2 border-slate-300"
                  >
                    <Search className="w-3 h-3 text-rose-600" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Order No & Date */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">เลขที่ใบสั่งขาย</Label>
                <Input
                  value={orderNo}
                  onChange={(e) => setOrderNo(e.target.value)}
                  maxLength={10}
                  className="mt-1 font-mono text-xs h-8"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">วันที่รับมัดจำ (DD/MM/YY)</Label>
                <div className="mt-1">
                  <AS400DatePicker
                    value={depositDate}
                    onChange={setDepositDate}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Amount & Payment Method */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">จำนวนเงินมัดจำ (บาท) *</Label>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  className="mt-1 font-mono text-sm h-8 text-right font-bold text-red-700"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">วิธีการชำระ</Label>
                <select
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value)}
                  className="mt-1 w-full h-8 text-xs rounded-md border border-slate-300 bg-white px-2 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="L">เงินสด (L)</option>
                  <option value="C">เช็คธนาคาร (C)</option>
                  <option value="T">เงินโอนเข้าบัญชี (T)</option>
                </select>
              </div>
            </div>

            {/* Bank and Cheque No */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">รหัสธนาคาร</Label>
                <select
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  className="mt-1 w-full h-8 text-xs rounded-md border border-slate-300 bg-white px-2 text-slate-800 font-mono"
                >
                  <option value="SSR">SSR — เงินสดย่อยสำนักงาน</option>
                  <option value="SCB">SCB — ธนาคารไทยพาณิชย์</option>
                  <option value="BBL">BBL — ธนาคารกรุงเทพ</option>
                  <option value="KBANK">KBANK — ธนาคารกสิกรไทย</option>
                  <option value="KTB">KTB — ธนาคารกรุงไทย</option>
                  <option value="BAY">BAY — ธนาคารกรุงศรีอยุธยา</option>
                  <option value="TTB">TTB — ธนาคารทหารไทยธนชาต</option>
                </select>
              </div>
              {paymentType === "C" ? (
                <div>
                  <Label className="text-xs font-semibold text-slate-700">เลขที่เช็ค</Label>
                  <Input
                    value={chequeNo}
                    onChange={(e) => setChequeNo(e.target.value)}
                    maxLength={20}
                    placeholder="เลขที่หน้าเช็ค..."
                    className="mt-1 font-mono text-xs h-8"
                  />
                </div>
              ) : (
                <div />
              )}
            </div>
          </div>

          <DialogFooter className="p-3 bg-slate-50 border-t border-slate-200">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setOpenModal(false)}
              className="text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={submitting}
              className="text-xs bg-rose-700 hover:bg-rose-800 text-white font-medium"
            >
              {submitting ? "กำลังบันทึก..." : "บันทึกรับมัดจำ (F10)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* F4 Lookup Modals */}
      <CustomerLookupModal
        open={custModalOpen}
        onOpenChange={setCustModalOpen}
        onSelect={handleSelectCustomer}
      />
      <ChassisLookupModal
        open={chassisModalOpen}
        onOpenChange={setChassisModalOpen}
        onSelect={handleSelectChassis}
      />
      <PlateLookupModal
        open={plateModalOpen}
        onOpenChange={setPlateModalOpen}
        onSelect={handleSelectPlate}
      />

      {/* Row Double Click Receipt Voucher Preview Modal */}
      <RedPlateVoucherModal
        open={voucherModalOpen}
        onOpenChange={setVoucherModalOpen}
        programCode="RPM210C"
        programTitle="ใบรับเงินมัดจำป้ายแดง (Red Plate Deposit Receipt)"
        item={selectedVoucherItem}
        columns={COLUMNS}
      />
    </>
  )
}
