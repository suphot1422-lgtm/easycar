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
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { RedPlateVoucherModal } from "../components/RedPlatesLookupModals"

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

const PROVINCE_OPTIONS = [
  { code: "01", name: "01 — ระยอง" },
  { code: "10", name: "10 — กรุงเทพมหานคร" },
  { code: "20", name: "20 — ชลบุรี" },
  { code: "21", name: "21 — จันทบุรี" },
  { code: "22", name: "22 — ตราด" },
  { code: "24", name: "24 — ฉะเชิงเทรา" },
]

export default function RPM110CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [platePrefix, setPlatePrefix] = useState("ก")
  const [plateNo, setPlateNo] = useState<number>(1)
  const [provinceCode, setProvinceCode] = useState("01")
  const [depositAmount, setDepositAmount] = useState<number>(3000)
  const [feeAmount, setFeeAmount] = useState<number>(0)
  const [purchaseDate, setPurchaseDate] = useState("")
  const [bookNo, setBookNo] = useState("")
  const [isAvailable, setIsAvailable] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  // Card Preview Modal state for double-click
  const [cardModalOpen, setCardModalOpen] = useState(false)
  const [selectedCardItem, setSelectedCardItem] = useState<any | null>(null)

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
          company_code: "99",
          branch_code: "00",
          plate_prefix: platePrefix.trim(),
          plate_no: Number(plateNo),
          province_code: provinceCode.trim() || "01",
          deposit_amount: Number(depositAmount) || 0,
          fee_amount: Number(feeAmount) || 0,
          book_no: bookNo.trim() || null,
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
    setPurchaseDate(item.purchase_date || "")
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
    setPurchaseDate("")
    setBookNo("")
    setIsAvailable(true)
    setOpenModal(true)
  }

  // Row double-click opens Red Plate Master Card Preview Modal with print button
  const handleRowDoubleClick = (item: any) => {
    setSelectedCardItem(item)
    setCardModalOpen(true)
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
        onRowDoubleClick={handleRowDoubleClick}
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

      {/* Add / Edit Master Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge className="bg-blue-600 text-white text-xs font-mono font-bold px-2 py-0.5">
                  RPM110
                </Badge>
                <DialogTitle className="text-base font-bold text-slate-900">
                  {isEditMode ? "แก้ไขทะเบียนป้ายแดง" : "เพิ่มทะเบียนป้ายแดงใหม่"}
                </DialogTitle>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                Blueprint: REDSRC/RPM110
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">หมวดอักษร</Label>
                <Input
                  value={platePrefix}
                  onChange={(e) => setPlatePrefix(e.target.value)}
                  maxLength={3}
                  disabled={isEditMode}
                  className={`mt-1 font-mono text-sm h-8 ${
                    isEditMode
                      ? "text-red-700 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      : ""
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
                    isEditMode
                      ? "text-red-700 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      : ""
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">รหัสจังหวัด</Label>
                <select
                  value={provinceCode}
                  onChange={(e) => setProvinceCode(e.target.value)}
                  className="mt-1 w-full h-8 text-xs rounded-md border border-slate-300 bg-white px-2 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  {PROVINCE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.name}
                    </option>
                  ))}
                </select>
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
                  className="mt-1 font-mono text-sm h-8 text-right font-semibold text-slate-900"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">ค่าธรรมเนียม (บาท)</Label>
                <Input
                  type="number"
                  value={feeAmount}
                  onChange={(e) => setFeeAmount(Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  className="mt-1 font-mono text-sm h-8 text-right text-slate-900"
                />
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs font-semibold text-slate-800 mb-1.5">สถานะความพร้อมใช้งาน</div>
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
              className="text-xs bg-rose-700 hover:bg-rose-800 text-white"
            >
              {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล (F10)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Double-Click Master Card Preview Modal */}
      <RedPlateVoucherModal
        open={cardModalOpen}
        onOpenChange={setCardModalOpen}
        programCode="RPM110C"
        programTitle="บัตรคุมทะเบียนป้ายแดง (Red Plate Registry Card)"
        item={selectedCardItem}
        columns={COLUMNS}
      />
    </>
  )
}
