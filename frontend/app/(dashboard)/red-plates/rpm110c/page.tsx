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

const COLUMNS: RedPlateReportColumn[] = [
  { header: "หมวดอักษร", key: "plate_prefix", width: "90px", align: "center" },
  { header: "เลขทะเบียน", key: "plate_no", width: "100px", align: "center" },
  { header: "ป้ายทะเบียนเต็ม", key: "full_plate_number", width: "130px", align: "center" },
  { header: "จังหวัด", key: "province_code", width: "90px", align: "center" },
  { header: "เงินมัดจำ", key: "deposit_amount", width: "130px", align: "right", format: "currency" },
  { header: "ค่าธรรมเนียม", key: "fee_amount", width: "120px", align: "right", format: "currency" },
  { header: "รวมมูลค่า", key: "total_value", width: "130px", align: "right", format: "currency" },
  { header: "วันที่จัดซื้อ", key: "purchase_date", width: "110px", align: "center", format: "date" },
  { header: "เล่มที่", key: "book_no", width: "120px", align: "center" },
  { header: "สถานะ", key: "status", width: "140px", align: "center", format: "badge" },
]

export default function RPM110CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [platePrefix, setPlatePrefix] = useState("ก")
  const [plateNo, setPlateNo] = useState<number>(1)
  const [provinceCode, setProvinceCode] = useState("01")
  const [depositAmount, setDepositAmount] = useState<number>(3000)
  const [feeAmount, setFeeAmount] = useState<number>(0)
  const [bookNo, setBookNo] = useState("")
  const [isAvailable, setIsAvailable] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleSave = async () => {
    if (!platePrefix.trim() || !plateNo) {
      alert("กรุณาระบุหมวดอักษรและเลขทะเบียน")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/red-plates/plates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plate_prefix: platePrefix.trim(),
          plate_no: Number(plateNo),
          province_code: provinceCode.trim() || "01",
          deposit_amount: Number(depositAmount) || 0,
          fee_amount: Number(feeAmount) || 0,
          book_no: bookNo.trim() || null,
          branch_code: "00",
          is_available: isAvailable,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกสำเร็จ")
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

  const handleOpenEdit = (item: any) => {
    setIsEditMode(true)
    setPlatePrefix(item.plate_prefix || "ก")
    setPlateNo(Number(item.plate_no) || 1)
    setProvinceCode(item.province_code || "01")
    setDepositAmount(Number(item.deposit_amount) || 0)
    setFeeAmount(Number(item.fee_amount) || 0)
    setBookNo(item.book_no === "-" ? "" : item.book_no || "")
    setIsAvailable(item.available_flag === "Y")
    setOpenModal(true)
  }

  const handleOpenAdd = () => {
    setIsEditMode(false)
    setPlatePrefix("ก")
    setPlateNo(1)
    setProvinceCode("01")
    setDepositAmount(3000)
    setFeeAmount(0)
    setBookNo("")
    setIsAvailable(true)
    setOpenModal(true)
  }

  return (
    <>
      <RedPlatesReportView
        key={refreshKey}
        programCode="RPM110C"
        programTitle="กำหนดค่าเริ่มต้นทะเบียนป้ายแดง"
        as400Source="ISZLIB/REDSRC/RPM110"
        endpoint="/api/v1/red-plates/plates"
        columns={COLUMNS}
        sortKey="plate_no"
        amountKey="deposit_amount"
        actionButtonLabel="เพิ่มทะเบียนใหม่ (F6)"
        onActionClick={handleOpenAdd}
        onRowClick={handleOpenEdit}
        filterOptions={[
          {
            label: "สถานะความพร้อม",
            key: "available_only",
            options: [
              { label: "ทั้งหมด", value: "ALL" },
              { label: "พร้อมใช้งาน (ว่าง)", value: "Y" },
              { label: "กำลังใช้งาน (ยืม)", value: "N" },
            ],
          },
        ]}
      />

      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md bg-white text-slate-900 border border-slate-300 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center justify-between border-b pb-2 border-slate-200">
              <span>{isEditMode ? "แก้ไขทะเบียนป้ายแดง" : "เพิ่มทะเบียนป้ายแดงใหม่"}</span>
              <span className="text-xs font-mono font-normal text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                RPM110
              </span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">หมวดอักษร</Label>
                <Input
                  value={platePrefix}
                  onChange={(e) => setPlatePrefix(e.target.value)}
                  maxLength={3}
                  disabled={isEditMode}
                  className={`mt-1 font-mono text-sm h-8 ${
                    isEditMode ? "bg-slate-100 text-red-700 font-bold" : ""
                  }`}
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">เลขทะเบียน</Label>
                <Input
                  type="number"
                  value={plateNo}
                  onChange={(e) => setPlateNo(Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  disabled={isEditMode}
                  className={`mt-1 font-mono text-sm h-8 ${
                    isEditMode ? "bg-slate-100 text-red-700 font-bold" : ""
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">รหัสจังหวัด</Label>
                <Input
                  value={provinceCode}
                  onChange={(e) => setProvinceCode(e.target.value)}
                  maxLength={2}
                  className="mt-1 font-mono text-sm h-8"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">เลขที่เล่ม</Label>
                <Input
                  value={bookNo}
                  onChange={(e) => setBookNo(e.target.value)}
                  maxLength={20}
                  className="mt-1 font-mono text-sm h-8"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">เงินมัดจำ (บาท)</Label>
                <Input
                  type="number"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  className="mt-1 font-mono text-sm h-8 text-right"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">ค่าธรรมเนียม (บาท)</Label>
                <Input
                  type="number"
                  value={feeAmount}
                  onChange={(e) => setFeeAmount(Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  className="mt-1 font-mono text-sm h-8 text-right"
                />
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs font-semibold text-slate-800 mb-1">สถานะความพร้อม</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAvailable(true)}
                  className={`flex-1 py-1.5 px-3 text-xs rounded border transition-colors ${
                    isAvailable
                      ? "bg-emerald-600 text-white border-emerald-600 font-semibold shadow-sm"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  พร้อมใช้งาน (ว่าง)
                </button>
                <button
                  type="button"
                  onClick={() => setIsAvailable(false)}
                  className={`flex-1 py-1.5 px-3 text-xs rounded border transition-colors ${
                    !isAvailable
                      ? "bg-rose-600 text-white border-rose-600 font-semibold shadow-sm"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  กำลังใช้งาน (ยืม)
                </button>
              </div>
            </div>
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
              {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล (F10)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
