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
  { header: "เลขที่เอกสาร", key: "doc_no", width: "100px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "รุ่นรถ", key: "model_code", width: "100px", align: "center" },
  { header: "ทะเบียนรถ", key: "plate_no", width: "110px", align: "center" },
  { header: "ค่าจดทะเบียน", key: "reg_fee", width: "110px", align: "right", format: "currency" },
  { header: "ค่าภาษีป้าย", key: "road_tax", width: "100px", align: "right", format: "currency" },
  { header: "ค่าบริการ", key: "service_fee", width: "100px", align: "right", format: "currency" },
  { header: "ยอดรวม (บาท)", key: "total_amount", width: "120px", align: "right", format: "currency" },
  { header: "วันที่จดทะเบียน", key: "reg_date", width: "95px", align: "center", format: "date" },
  { header: "วันหมดอายุ", key: "expiry_date", width: "95px", align: "center", format: "date" },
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
  const [customerCode, setCustomerCode] = useState("")
  const [chassisNo, setChassisNo] = useState("")
  const [modelCode, setModelCode] = useState("")
  const [plateCat, setPlateCat] = useState("")
  const [plateNum, setPlateNum] = useState("")
  const [regFee, setRegFee] = useState<number>(0)
  const [roadTax, setRoadTax] = useState<number>(0)
  const [serviceFee, setServiceFee] = useState<number>(0)
  const [docDate, setDocDate] = useState("")
  const [expiryDate, setExpiryDate] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const totalAmount = (regFee || 0) + (roadTax || 0) + (serviceFee || 0)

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
          customer_code: customerCode.trim(),
          chassis_no: chassisNo.trim(),
          model_code: modelCode.trim() || "ISUZU",
          plate_category: plateCat.trim() || "1กข",
          plate_number: plateNum.trim(),
          province_code: "01",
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
        programCode="RGM220C"
        programTitle="บันทึก/แก้ไข เคลียร์เงินทะเบียน"
        as400Source="ISZLIB/REGSRC/RGM220"
        endpoint="/api/v1/registration/clearances"
        columns={COLUMNS}
        filterOptions={FILTER_OPTIONS}
        amountKey="total_amount"
        sortKey="customer_code"
        actionButtonLabel="+ บันทึกเคลียร์เงินทะเบียน"
        onActionClick={() => {
          setCustomerCode("")
          setChassisNo("")
          setModelCode("D-MAX")
          setPlateCat("")
          setPlateNum("")
          setRegFee(3300)
          setRoadTax(835)
          setServiceFee(500)
          setDocDate("")
          setExpiryDate("")
          setOpenModal(true)
        }}
      />

      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="sm:max-w-lg bg-white text-slate-900 border border-slate-300 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center justify-between">
              <span>บันทึกข้อมูลการจดทะเบียนและเคลียร์เงิน (RGM220C)</span>
              <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                BIKAM7
              </span>
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">รหัสลูกค้า *</Label>
              <Input
                value={customerCode}
                onChange={(e) => setCustomerCode(e.target.value)}
                maxLength={7}
                className="h-8 text-xs font-mono uppercase"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">รุ่นรถ</Label>
              <Input
                value={modelCode}
                onChange={(e) => setModelCode(e.target.value)}
                maxLength={20}
                className="h-8 text-xs"
              />
            </div>

            <div className="col-span-2 space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">เลขตัวถัง (Chassis No.) *</Label>
              <Input
                value={chassisNo}
                onChange={(e) => setChassisNo(e.target.value)}
                maxLength={25}
                className="h-8 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">หมวดทะเบียน</Label>
              <Input
                value={plateCat}
                onChange={(e) => setPlateCat(e.target.value)}
                maxLength={4}
                className="h-8 text-xs text-center"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">เลขทะเบียน *</Label>
              <Input
                value={plateNum}
                onChange={(e) => setPlateNum(e.target.value)}
                maxLength={10}
                className="h-8 text-xs text-center font-bold"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">ค่าจดทะเบียน (บาท)</Label>
              <Input
                type="number"
                value={regFee || ""}
                onChange={(e) => setRegFee(parseFloat(e.target.value) || 0)}
                onFocus={(e) => e.target.select()}
                className="h-8 text-xs text-right font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">ค่าภาษีป้าย (บาท)</Label>
              <Input
                type="number"
                value={roadTax || ""}
                onChange={(e) => setRoadTax(parseFloat(e.target.value) || 0)}
                onFocus={(e) => e.target.select()}
                className="h-8 text-xs text-right font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">ค่าบริการ/อื่นๆ (บาท)</Label>
              <Input
                type="number"
                value={serviceFee || ""}
                onChange={(e) => setServiceFee(parseFloat(e.target.value) || 0)}
                onFocus={(e) => e.target.select()}
                className="h-8 text-xs text-right font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">ยอดรวมทั้งสิ้น (คำนวณ)</Label>
              <div className="h-8 px-2 flex items-center justify-end bg-slate-100 border border-slate-200 rounded font-mono font-bold text-emerald-800 text-xs">
                {formatCurrency(totalAmount)}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">วันที่จดทะเบียน (DD/MM/YY)</Label>
              <Input
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                maxLength={8}
                className="h-8 text-xs font-mono text-center"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-slate-700">วันหมดอายุภาษี (DD/MM/YY)</Label>
              <Input
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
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
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleSaveClearance}
              disabled={submitting}
              className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
            >
              {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
