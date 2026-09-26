"use client"

import { useState } from "react"
import { ReceiptsReportView, ReceiptReportColumn } from "../components/ReceiptsReportView"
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
  { header: "ยอดเงิน (บาท)", key: "amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะเช็ค", key: "status", width: "110px", align: "center", format: "badge" },
]

export default function ARM240CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [selectedCheque, setSelectedCheque] = useState<any>(null)
  const [exchangeType, setExchangeType] = useState("new_cheque")
  const [newChequeNo, setNewChequeNo] = useState("")
  const [newChequeDate, setNewChequeDate] = useState("")
  const [newBankCode, setNewBankCode] = useState("")
  const [reason, setReason] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleExchange = async () => {
    if (!selectedCheque) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/receipts/cheques/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          old_cheque_no: selectedCheque.cheque_no,
          exchange_type: exchangeType,
          new_cheque_no: newChequeNo.trim() || undefined,
          new_cheque_date: newChequeDate.trim() || undefined,
          new_bank_code: newBankCode.trim() || undefined,
          reason: reason.trim() || undefined,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "เปลี่ยน/แลกเช็คสำเร็จ")
        setOpenModal(false)
        setRefreshKey((k) => k + 1)
      } else {
        alert("เกิดข้อผิดพลาดในการทำรายการ")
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
        programCode="ARM240C"
        programTitle="ทำการเปลี่ยนหรือแลกเช็ค"
        as400Source="ISZLIB/CUSSRC/ARM240"
        endpoint="/api/v1/receipts/cheques"
        columns={COLUMNS}
        amountKey="amount"
        actionButtonLabel="ทำการเปลี่ยนหรือแลกเช็ค (F1)"
        onActionClick={() => {
          if (!selectedCheque) {
            alert("กรุณาคลิกเลือกเช็คที่ต้องการเปลี่ยนหรือแลกก่อน")
            return
          }
          setOpenModal(true)
        }}
        onRowClick={(row) => {
          setSelectedCheque(row)
        }}
      />

      {/* Exchange Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">ARM240</span>
              ทำการเปลี่ยนหรือแลกเช็ค (Cheque Exchange / Return)
            </DialogTitle>
          </DialogHeader>

          {selectedCheque && (
            <div className="space-y-3 text-xs py-2">
              <div className="bg-muted/30 p-2.5 rounded space-y-1">
                <div>เช็คเดิมเลขที่: <strong className="font-mono text-sm">{selectedCheque.cheque_no}</strong></div>
                <div>ลูกค้า: <span>{selectedCheque.customer_name}</span></div>
                <div>ยอดเงิน: <strong className="text-emerald-700 font-mono">{formatCurrency(selectedCheque.amount)} บาท</strong></div>
              </div>

              <div>
                <Label className="text-[11px] text-muted-foreground">รูปแบบการทำรายการ</Label>
                <select
                  value={exchangeType}
                  onChange={(e) => setExchangeType(e.target.value)}
                  className="h-7 w-full px-2 text-xs rounded border border-input bg-background mt-1"
                >
                  <option value="new_cheque">เปลี่ยนเป็นเช็คใบใหม่ (Exchange for New Cheque)</option>
                  <option value="cash">แลกเปลี่ยนเป็นเงินสด / คืนเช็ค (Return & Cash)</option>
                </select>
              </div>

              {exchangeType === "new_cheque" && (
                <div className="space-y-2 border p-2 rounded bg-muted/20">
                  <div>
                    <Label className="text-[11px] text-muted-foreground">เลขที่เช็คใบใหม่</Label>
                    <Input
                      value={newChequeNo}
                      onChange={(e) => setNewChequeNo(e.target.value)}
                      placeholder="เลขที่เช็คใหม่"
                      className="h-7 text-xs font-mono mt-1"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px] text-muted-foreground">วันที่หน้าเช็คใหม่</Label>
                      <Input
                        value={newChequeDate}
                        onChange={(e) => setNewChequeDate(e.target.value)}
                        placeholder="DD/MM/YY"
                        className="h-7 text-xs font-mono mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">รหัสธนาคารใหม่</Label>
                      <Input
                        value={newBankCode}
                        onChange={(e) => setNewBankCode(e.target.value)}
                        placeholder="เช่น SSB, SCB"
                        className="h-7 text-xs font-mono mt-1"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <Label className="text-[11px] text-muted-foreground">เหตุผลการเปลี่ยน/แลกเช็ค</Label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="เช่น เช็คมีปัญหา, เลื่อนวันครบกำหนด"
                  className="h-7 text-xs mt-1"
                />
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
              onClick={handleExchange}
              disabled={submitting}
            >
              {submitting ? "กำลังบันทึก..." : "ยืนยันการเปลี่ยน/แลกเช็ค"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
