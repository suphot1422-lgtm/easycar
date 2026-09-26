"use client"

import { useState } from "react"
import {
  RegistrationReportView,
  RegistrationReportColumn,
  RegistrationFilterOption,
} from "../components/RegistrationReportView"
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
  { header: "เลขที่เช็ค", key: "cheque_no", width: "110px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "80px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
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
      { label: "SCB", value: "SCB" },
      { label: "BBL", value: "BBL" },
      { label: "KBANK", value: "KBANK" },
      { label: "KTB", value: "KTB" },
      { label: "TTB", value: "TTB" },
      { label: "BAY", value: "BAY" },
    ],
  },
]

export default function RGM270CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [selectedCheque, setSelectedCheque] = useState<any>(null)
  const [chequeNo, setChequeNo] = useState("")
  const [bankCode, setBankCode] = useState("SCB")
  const [clearDate, setClearDate] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleClearCheque = async () => {
    if (!chequeNo.trim()) {
      alert("กรุณาระบุเลขที่เช็ค")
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
        actionButtonLabel="บันทึกหักบัญชีเช็ค"
        onActionClick={() => {
          setSelectedCheque(null)
          setChequeNo("")
          setBankCode("SCB")
          setClearDate("")
          setOpenModal(true)
        }}
        onRowClick={(row) => {
          setSelectedCheque(row)
          setChequeNo(row.cheque_no || "")
          setBankCode(row.bank_code || "SCB")
          setClearDate(row.due_date || "")
          setOpenModal(true)
        }}
      />

      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="sm:max-w-md bg-white text-slate-900 border border-slate-300 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center justify-between">
              <span>บันทึกหักบัญชีธนาคารตามเลขที่เช็ค (RGM270C)</span>
              <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                BIKRT7
              </span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {selectedCheque && (
              <div className="p-2.5 bg-slate-50 rounded border border-slate-200 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">ลูกค้า:</span>
                  <span className="font-semibold text-slate-800">
                    {selectedCheque.customer_name} ({selectedCheque.customer_code})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ยอดเงินตามเช็ค:</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatCurrency(selectedCheque.amount)} บาท
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">สถานะปัจจุบัน:</span>
                  <span className="font-semibold text-slate-700">
                    {selectedCheque.status}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">เลขที่เช็ค *</Label>
              <Input
                value={chequeNo}
                onChange={(e) => setChequeNo(e.target.value)}
                maxLength={20}
                placeholder="ระบุเลขที่เช็ค"
                className="h-8 text-xs font-mono font-bold"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">ธนาคาร</Label>
              <Input
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                maxLength={10}
                className="h-8 text-xs uppercase"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">วันที่ตัดหักบัญชี (DD/MM/YY)</Label>
              <Input
                value={clearDate}
                onChange={(e) => setClearDate(e.target.value)}
                maxLength={8}
                className="h-8 text-xs font-mono text-center"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-slate-200">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setOpenModal(false)}
              className="h-8 text-xs border-slate-300"
            >
              ปิด
            </Button>
            <Button
              size="sm"
              onClick={handleClearCheque}
              disabled={submitting}
              className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
            >
              {submitting ? "กำลังดำเนินการ..." : "ยืนยันหักบัญชี"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
