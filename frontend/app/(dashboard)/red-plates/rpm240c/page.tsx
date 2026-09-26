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
import { formatCurrency } from "@/lib/utils"

const COLUMNS: RedPlateReportColumn[] = [
  { header: "เลขที่เช็ค", key: "cheque_no", width: "110px", align: "center" },
  { header: "วันที่เช็ค", key: "cheque_date", width: "105px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date", width: "105px", align: "center", format: "date" },
  { header: "ธนาคาร", key: "bank_code", width: "90px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "ยอดเงินหน้าเช็ค", key: "amount", width: "135px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "130px", align: "center", format: "badge" },
]

export default function RPM240CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [selectedCheque, setSelectedCheque] = useState<any>(null)
  const [clearDate, setClearDate] = useState("")
  const [bankCode, setBankCode] = useState("SCB")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleOpenClear = (row: any) => {
    setSelectedCheque(row)
    setBankCode(row.bank_code || "SCB")
    setClearDate("")
    setOpenModal(true)
  }

  const handleSave = async () => {
    if (!selectedCheque?.cheque_no) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/red-plates/cheques/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cheque_no: selectedCheque.cheque_no,
          clear_date: clearDate.trim() || undefined,
          bank_code: bankCode.trim(),
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกหักบัญชีเช็คสำเร็จ")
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
      <RedPlatesReportView
        key={refreshKey}
        programCode="RPM240C"
        programTitle="บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค"
        as400Source="ISZLIB/REDSRC/RPM240"
        endpoint="/api/v1/red-plates/cheques"
        columns={COLUMNS}
        sortKey="customer_code"
        amountKey="amount"
        actionButtonLabel="คลิกเลือกเช็คเพื่อหักบัญชี"
        onRowClick={handleOpenClear}
        filterOptions={[
          {
            label: "ธนาคาร",
            key: "bank_code",
            options: [
              { label: "ทุกธนาคาร", value: "ALL" },
              { label: "SCB", value: "SCB" },
              { label: "BBL", value: "BBL" },
              { label: "KBANK", value: "KBANK" },
              { label: "KTB", value: "KTB" },
              { label: "BAY", value: "BAY" },
            ],
          },
        ]}
      />

      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md bg-white text-slate-900 border border-slate-300 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center justify-between border-b pb-2 border-slate-200">
              <span>บันทึกหักบัญชีเช็คธนาคาร</span>
              <span className="text-xs font-mono font-normal text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                RPM240
              </span>
            </DialogTitle>
          </DialogHeader>

          {selectedCheque && (
            <div className="space-y-3.5 py-2">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">เลขที่เช็ค:</span>
                  <span className="font-mono text-sm font-bold text-red-700">
                    {selectedCheque.cheque_no}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">ลูกค้า:</span>
                  <span className="font-medium text-slate-800 text-right">
                    {selectedCheque.customer_name} ({selectedCheque.customer_code})
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">ยอดเงินหน้าเช็ค:</span>
                  <span className="font-mono font-bold text-rose-700">
                    {formatCurrency(selectedCheque.amount)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">สถานะปัจจุบัน:</span>
                  <span className="font-medium text-slate-700">
                    {selectedCheque.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold text-slate-700">วันที่หักบัญชี (DD/MM/YY)</Label>
                  <div className="mt-1">
                    <AS400DatePicker
                      value={clearDate}
                      onChange={setClearDate}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs font-semibold text-slate-700">รหัสธนาคาร</Label>
                  <Input
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    maxLength={5}
                    className="mt-1 font-mono text-sm h-8 uppercase"
                  />
                </div>
              </div>
            </div>
          )}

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
              {submitting ? "กำลังบันทึก..." : "ยืนยันหักบัญชีเช็ค (F9)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
