"use client"

import { useState } from "react"
import { RegistrationReportView, RegistrationReportColumn, RegistrationFilterOption } from "../components/RegistrationReportView"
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
import { formatCurrency } from "@/lib/utils"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "100px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขที่อ้างอิง", key: "ref_invoice_no", width: "130px", align: "center" },
  { header: "วันที่รับเงิน", key: "receipt_date", width: "95px", align: "center", format: "date" },
  { header: "ประเภทชำระ", key: "payment_type_name", width: "95px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "70px", align: "center" },
  { header: "เลขที่เช็ค", key: "cheque_no", width: "100px", align: "center" },
  { header: "ยอดเงิน (บาท)", key: "amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "90px", align: "center", format: "badge" },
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
  const [customerCode, setCustomerCode] = useState("")
  const [refDocNo, setRefDocNo] = useState("")
  const [paymentDate, setPaymentDate] = useState("")
  const [amount, setAmount] = useState<number>(0)
  const [paymentType, setPaymentType] = useState("L")
  const [bankCode, setBankCode] = useState("SSR")
  const [chequeNo, setChequeNo] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleSavePayment = async () => {
    if (!customerCode.trim() || !refDocNo.trim() || amount <= 0) {
      alert("กรุณากรอกรหัสลูกค้า เลขที่อ้างอิง และจำนวนเงิน")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/registration/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_code: customerCode.trim(),
          ref_doc_no: refDocNo.trim(),
          payment_date: paymentDate.trim() || undefined,
          amount,
          payment_type: paymentType,
          bank_code: bankCode.trim(),
          cheque_no: chequeNo.trim() || undefined,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกเงินรับแทนทะเบียนสำเร็จ")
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
        actionButtonLabel="บันทึกเงินรับแทน (F6)"
        onActionClick={() => setOpenModal(true)}
      />

      {/* Payment Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">RGM260</span>
              บันทึกเงินรับแทนงานทะเบียน
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 text-xs py-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px] text-muted-foreground">รหัสลูกค้า</Label>
                <Input
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value)}
                  placeholder="เช่น 1025275"
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">เลขที่อ้างอิง / ใบจอง</Label>
                <Input
                  value={refDocNo}
                  onChange={(e) => setRefDocNo(e.target.value)}
                  placeholder="เช่น 010001"
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px] text-muted-foreground">วันที่รับเงิน</Label>
                <Input
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  placeholder="DD/MM/YY"
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">วิธีการชำระ</Label>
                <select
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value)}
                  className="h-7 w-full px-2 text-xs rounded border border-input bg-background mt-1"
                >
                  <option value="L">เงินสด (L)</option>
                  <option value="C">เช็ค (C)</option>
                  <option value="T">โอนเงิน (T)</option>
                </select>
              </div>
            </div>

            <div>
              <Label className="text-[11px] text-muted-foreground">จำนวนเงินรับแทน (บาท)</Label>
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                className="h-7 text-xs font-mono mt-1"
              />
            </div>

            {paymentType === "C" && (
              <div className="grid grid-cols-2 gap-2 p-2 bg-muted/20 border rounded">
                <div>
                  <Label className="text-[11px] text-muted-foreground">รหัสธนาคาร</Label>
                  <Input
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    placeholder="เช่น SCB, BBL"
                    className="h-7 text-xs font-mono mt-1"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">เลขที่เช็ค</Label>
                  <Input
                    value={chequeNo}
                    onChange={(e) => setChequeNo(e.target.value)}
                    placeholder="เลขที่เช็ค"
                    className="h-7 text-xs font-mono mt-1"
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setOpenModal(false)}>
              ยกเลิก
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white"
              onClick={handleSavePayment}
              disabled={submitting}
            >
              {submitting ? "กำลังบันทึก..." : "ยืนยันรับเงิน"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
