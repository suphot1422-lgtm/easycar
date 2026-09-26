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
  { header: "เลขที่ใบรับล่วงหน้า", key: "advance_no", width: "130px", align: "center" },
  { header: "รหัสเอกสาร", key: "doc_code", width: "80px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "วันที่รับเงิน", key: "receipt_date", width: "95px", align: "center", format: "date" },
  { header: "วิธีการชำระ", key: "pay_in_type_name", width: "100px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "70px", align: "center" },
  { header: "ยอดเงิน (บาท)", key: "amount", width: "120px", align: "right", format: "currency" },
  { header: "หมายเหตุ", key: "notes" },
  { header: "สถานะ", key: "status", width: "110px", align: "center", format: "badge" },
]

export default function ARM230CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [selectedAdvance, setSelectedAdvance] = useState<any>(null)
  const [invoices, setInvoices] = useState<any[]>([])
  const [selectedInvoiceNo, setSelectedInvoiceNo] = useState("")
  const [applyAmount, setApplyAmount] = useState<number>(0)
  const [loadingInvoices, setLoadingInvoices] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleOpenApplyModal = async (adv: any) => {
    setSelectedAdvance(adv)
    setApplyAmount(adv.amount)
    setOpenModal(true)
    setLoadingInvoices(true)
    try {
      const res = await fetch(`/api/v1/receipts/invoices?customer_code=${encodeURIComponent(adv.customer_code)}&unpaid_only=true`)
      if (res.ok) {
        const data = await res.json()
        setInvoices(data.items || [])
        if ((data.items || []).length > 0) {
          setSelectedInvoiceNo(data.items[0].invoice_no)
        }
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingInvoices(false)
    }
  }

  const handleApply = async () => {
    if (!selectedAdvance || !selectedInvoiceNo) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/receipts/advances/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          advance_no: selectedAdvance.advance_no,
          customer_code: selectedAdvance.customer_code,
          invoice_no: selectedInvoiceNo,
          amount_to_apply: applyAmount,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "ตัดยอดสำเร็จ")
        setOpenModal(false)
        setRefreshKey((k) => k + 1)
      } else {
        alert("เกิดข้อผิดพลาดในการตัดยอด")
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
        programCode="ARM230C"
        programTitle="บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน้ต ล่วงหน้า"
        as400Source="ISZLIB/CUSSRC/ARM230"
        endpoint="/api/v1/receipts/advances"
        columns={COLUMNS}
        amountKey="amount"
        actionButtonLabel="ตัดยอดเงินรับล่วงหน้า (F6)"
        onActionClick={() => {
          if (!selectedAdvance) {
            alert("กรุณาคลิกเลือกรายการใบรับเงินล่วงหน้าในตารางก่อน")
            return
          }
          handleOpenApplyModal(selectedAdvance)
        }}
        onRowClick={(row) => {
          setSelectedAdvance(row)
        }}
      />

      {/* Apply Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">ARM230</span>
              นำเงินรับล่วงหน้าไปตัดยอดใบกำกับภาษี
            </DialogTitle>
          </DialogHeader>

          {selectedAdvance && (
            <div className="space-y-3 text-xs py-2">
              <div className="bg-muted/30 p-2.5 rounded space-y-1">
                <div>ใบรับเงินล่วงหน้า: <strong className="font-mono text-sm">{selectedAdvance.advance_no}</strong></div>
                <div>ลูกค้า: <span>{selectedAdvance.customer_name}</span></div>
                <div>ยอดเงินคงเหลือ: <strong className="text-emerald-700 font-mono">{formatCurrency(selectedAdvance.amount)} บาท</strong></div>
              </div>

              <div>
                <Label className="text-[11px] text-muted-foreground">เลือกใบกำกับภาษีที่ต้องการตัดยอด</Label>
                {loadingInvoices ? (
                  <div className="py-2 text-muted-foreground">กำลังค้นหาใบกำกับภาษีคงค้าง...</div>
                ) : invoices.length === 0 ? (
                  <div className="py-2 text-red-600">ไม่พบใบกำกับภาษีที่มียอดค้างชำระสำหรับลูกค้ารายนี้</div>
                ) : (
                  <select
                    value={selectedInvoiceNo}
                    onChange={(e) => setSelectedInvoiceNo(e.target.value)}
                    className="h-8 w-full px-2 text-xs rounded border border-input bg-background mt-1 font-mono"
                  >
                    {invoices.map((inv) => (
                      <option key={inv.invoice_no} value={inv.invoice_no}>
                        {inv.invoice_no} ({inv.invoice_date}) - ค้างชำระ: {formatCurrency(inv.balance_amount)} บาท
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <Label className="text-[11px] text-muted-foreground">จำนวนเงินที่ต้องการตัดยอด (บาท)</Label>
                <Input
                  type="number"
                  value={applyAmount}
                  onChange={(e) => setApplyAmount(parseFloat(e.target.value) || 0)}
                  className="h-7 text-xs font-mono mt-1"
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
              onClick={handleApply}
              disabled={submitting || invoices.length === 0}
            >
              {submitting ? "กำลังบันทึก..." : "ยืนยันตัดยอด"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
