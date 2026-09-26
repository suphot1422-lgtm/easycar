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
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const COLUMNS: RedPlateReportColumn[] = [
  { header: "เลขที่ใบคืนเงิน", key: "doc_no", width: "105px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "วันที่คืนเงิน", key: "refund_date", width: "105px", align: "center", format: "date" },
  { header: "จำนวนเงินคืน", key: "amount", width: "125px", align: "right", format: "currency" },
  { header: "วิธีชำระ", key: "payment_type", width: "90px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "90px", align: "center" },
  { header: "สถานะ", key: "status", width: "130px", align: "center", format: "badge" },
]

export default function RPM230CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [customerCode, setCustomerCode] = useState("")
  const [chassisNo, setChassisNo] = useState("")
  const [refundDate, setRefundDate] = useState("")
  const [amount, setAmount] = useState<number>(3000)
  const [paymentType, setPaymentType] = useState("L")
  const [bankCode, setBankCode] = useState("SSR")
  const [chequeNo, setChequeNo] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleSave = async () => {
    if (!customerCode.trim()) {
      alert("กรุณาระบุรหัสลูกค้า")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/red-plates/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: "88",
          branch_code: "00",
          customer_code: customerCode.trim(),
          refund_date: refundDate.trim() || undefined,
          amount: Number(amount) || 0,
          chassis_no: chassisNo.trim(),
          payment_type: paymentType,
          bank_code: bankCode.trim(),
          cheque_no: chequeNo.trim() || null,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกคืนเงินทดรองสำเร็จ")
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
    setChassisNo("")
    setRefundDate("")
    setAmount(3000)
    setPaymentType("L")
    setBankCode("SSR")
    setChequeNo("")
    setOpenModal(true)
  }

  return (
    <>
      <RedPlatesReportView
        key={refreshKey}
        programCode="RPM230C"
        programTitle="บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง"
        as400Source="ISZLIB/REDSRC/RPM230"
        endpoint="/api/v1/red-plates/refunds"
        columns={COLUMNS}
        sortKey="customer_code"
        amountKey="amount"
        actionButtonLabel="บันทึกคืนเงินทดรอง (F6)"
        onActionClick={handleOpenAdd}
      />

      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md bg-white text-slate-900 border border-slate-300 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center justify-between border-b pb-2 border-slate-200">
              <span>บันทึกคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง</span>
              <span className="text-xs font-mono font-normal text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                RPM230
              </span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3.5 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">รหัสลูกค้า</Label>
                <Input
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value)}
                  maxLength={7}
                  className="mt-1 font-mono text-sm h-8"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">เลขตัวถัง</Label>
                <Input
                  value={chassisNo}
                  onChange={(e) => setChassisNo(e.target.value)}
                  maxLength={20}
                  className="mt-1 font-mono text-sm h-8"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">วันที่คืนเงิน (DD/MM/YY)</Label>
                <div className="mt-1">
                  <AS400DatePicker
                    value={refundDate}
                    onChange={setRefundDate}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">จำนวนเงินคืน (บาท)</Label>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  className="mt-1 font-mono text-sm h-8 text-right"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">วิธีการรับชำระ</Label>
                <select
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value)}
                  className="mt-1 w-full h-8 text-xs rounded-md border border-slate-300 bg-white px-2 text-slate-800"
                >
                  <option value="L">เงินสด (L)</option>
                  <option value="C">เช็คธนาคาร (C)</option>
                  <option value="T">เงินโอนบัญชี (T)</option>
                </select>
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">รหัสธนาคาร</Label>
                <Input
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  maxLength={3}
                  className="mt-1 font-mono text-sm h-8 uppercase"
                />
              </div>
            </div>

            {paymentType === "C" && (
              <div>
                <Label className="text-xs font-semibold text-slate-700">เลขที่เช็ค</Label>
                <Input
                  value={chequeNo}
                  onChange={(e) => setChequeNo(e.target.value)}
                  maxLength={20}
                  className="mt-1 font-mono text-sm h-8"
                />
              </div>
            )}
          </div>

          <DialogFooter className="border-t pt-3 border-slate-200">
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
              className="text-xs bg-rose-700 hover:bg-rose-800 text-white"
            >
              {submitting ? "กำลังบันทึก..." : "บันทึกคืนเงิน (F10)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
