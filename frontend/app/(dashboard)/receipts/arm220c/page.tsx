"use client"

import { useState } from "react"
import { ReceiptsReportView, ReceiptReportColumn, ReceiptFilterOption } from "../components/ReceiptsReportView"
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

const COLUMNS: ReceiptReportColumn[] = [
  { header: "เลขที่เช็ค", key: "cheque_no", width: "110px", align: "center" },
  { header: "วันที่หน้าเช็ค", key: "cheque_date", width: "100px", align: "center", format: "date" },
  { header: "รหัสธนาคาร", key: "bank_code", width: "80px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขที่ใบเสร็จ", key: "receipt_no", width: "100px", align: "center" },
  { header: "ประเภทนำฝาก", key: "pay_in_type", width: "130px", align: "center" },
  { header: "ยอดเงินหน้าเช็ค", key: "amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "110px", align: "center", format: "badge" },
]

export default function ARM220CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [selectedCheque, setSelectedCheque] = useState<any>(null)
  const [clearDate, setClearDate] = useState("")
  const [bankAccount, setBankAccount] = useState("SSB")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleDeposit = async () => {
    if (!selectedCheque) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/receipts/cheques/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cheque_no: selectedCheque.cheque_no,
          clear_date: clearDate.trim() || undefined,
          bank_code: bankAccount.trim(),
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "นำฝากเช็คเรียบร้อยแล้ว")
        setOpenModal(false)
        setRefreshKey((k) => k + 1)
      } else {
        alert("เกิดข้อผิดพลาดในการนำฝาก")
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
      <ReceiptsReportView
        key={refreshKey}
        programCode="ARM220C"
        programTitle="นำฝากเช็คเข้าบัญชีเมื่อครบกำหนด"
        as400Source="ISZLIB/CUSSRC/ARM220"
        endpoint="/api/v1/receipts/cheques"
        columns={COLUMNS}
        amountKey="amount"
        actionButtonLabel="นำฝากเช็คเข้าธนาคาร (F1)"
        onActionClick={() => {
          if (!selectedCheque) {
            alert("กรุณาคลิกเลือกรายการเช็คในตารางก่อน")
            return
          }
          setOpenModal(true)
        }}
        onRowClick={(row) => {
          setSelectedCheque(row)
        }}
      />

      {/* Deposit Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">ARM220</span>
              นำฝากเช็คเข้าบัญชีธนาคาร (Deposit Cheque)
            </DialogTitle>
          </DialogHeader>

          {selectedCheque && (
            <div className="space-y-3 text-xs py-2">
              <div className="bg-muted/30 p-2.5 rounded space-y-1">
                <div>เลขที่เช็ค: <strong className="font-mono text-sm">{selectedCheque.cheque_no}</strong></div>
                <div>ลูกค้า: <span>{selectedCheque.customer_name}</span></div>
                <div>ยอดเงิน: <strong className="text-emerald-700 font-mono">{formatCurrency(selectedCheque.amount)} บาท</strong></div>
                <div>วันที่หน้าเช็ค: <span className="font-mono">{selectedCheque.cheque_date}</span></div>
                <div>ธนาคารเจ้าของเช็ค: <span className="font-mono">{selectedCheque.bank_code}</span></div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[11px] text-muted-foreground">วันที่นำฝาก / วันที่ตัดยอด</Label>
                  <Input
                    value={clearDate}
                    onChange={(e) => setClearDate(e.target.value)}
                    placeholder="DD/MM/YY"
                    className="h-7 text-xs font-mono mt-1"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">เข้าบัญชีธนาคาร</Label>
                  <Input
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="เช่น SSB, SCB"
                    className="h-7 text-xs font-mono mt-1"
                  />
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setOpenModal(false)}>
              ยกเลิก
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={handleDeposit}
              disabled={submitting}
            >
              {submitting ? "กำลังบันทึก..." : "ยืนยันนำฝากเช็ค"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
