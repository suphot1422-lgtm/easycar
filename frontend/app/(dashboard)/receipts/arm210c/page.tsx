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
  { header: "เลขที่ใบเสร็จ", key: "receipt_no", width: "110px", align: "center" },
  { header: "วันที่รับเงิน", key: "receipt_date", width: "95px", align: "center", format: "date" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "ใบกำกับภาษี", key: "invoice_no", width: "130px", align: "center" },
  { header: "ประเภทชำระ", key: "payment_type_name", width: "100px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "70px", align: "center" },
  { header: "เลขที่เช็ค", key: "cheque_no", width: "100px", align: "center" },
  { header: "ยอดเงิน (บาท)", key: "amount_paid", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "70px", align: "center", format: "badge" },
]

const FILTER_OPTIONS: ReceiptFilterOption[] = [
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

export default function ARM210CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [openDetailModal, setOpenDetailModal] = useState(false)
  const [selectedReceipt, setSelectedReceipt] = useState<any>(null)

  // Form State
  const [customerCode, setCustomerCode] = useState("")
  const [paymentDate, setPaymentDate] = useState("")
  const [paymentType, setPaymentType] = useState("L")
  const [bankCode, setBankCode] = useState("")
  const [chequeNo, setChequeNo] = useState("")
  const [chequeDate, setChequeDate] = useState("")
  const [invoices, setInvoices] = useState<any[]>([])
  const [selectedInvoices, setSelectedInvoices] = useState<Record<string, boolean>>({})
  const [paidAmounts, setPaidAmounts] = useState<Record<string, number>>({})
  const [loadingInvoices, setLoadingInvoices] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleSearchInvoices = async () => {
    if (!customerCode.trim()) return
    setLoadingInvoices(true)
    try {
      const res = await fetch(`/api/v1/receipts/invoices?customer_code=${encodeURIComponent(customerCode.trim())}&unpaid_only=true`)
      if (res.ok) {
        const data = await res.json()
        setInvoices(data.items || [])
        const sel: Record<string, boolean> = {}
        const amts: Record<string, number> = {}
        ;(data.items || []).forEach((inv: any) => {
          sel[inv.invoice_no] = true
          amts[inv.invoice_no] = inv.balance_amount
        })
        setSelectedInvoices(sel)
        setPaidAmounts(amts)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingInvoices(false)
    }
  }

  const handleCreatePayment = async () => {
    const chosen = invoices.filter((inv) => selectedInvoices[inv.invoice_no])
    if (chosen.length === 0) {
      alert("กรุณาเลือกใบกำกับภาษีที่ต้องการรับชำระ")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/receipts/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_code: customerCode.trim(),
          payment_date: paymentDate.trim() || undefined,
          payment_type: paymentType,
          bank_code: bankCode.trim() || undefined,
          cheque_no: chequeNo.trim() || undefined,
          cheque_date: chequeDate.trim() || undefined,
          invoices: chosen.map((inv) => ({
            invoice_no: inv.invoice_no,
            doc_code: inv.doc_code,
            amount_paid: paidAmounts[inv.invoice_no] || inv.balance_amount,
          })),
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "ออกใบเสร็จรับเงินสำเร็จ")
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

  const totalPaymentAmt = invoices
    .filter((inv) => selectedInvoices[inv.invoice_no])
    .reduce((sum, inv) => sum + (Number(paidAmounts[inv.invoice_no]) || 0), 0)

  return (
    <>
      <ReceiptsReportView
        key={refreshKey}
        programCode="ARM210C"
        programTitle="ออกใบเสร็จรับเงิน อ้างถึงใบกำกับภาษี"
        as400Source="ISZLIB/CUSSRC/ARM210"
        endpoint="/api/v1/receipts/receipts"
        columns={COLUMNS}
        filterOptions={FILTER_OPTIONS}
        amountKey="amount_paid"
        actionButtonLabel="ออกใบเสร็จรับเงินใหม่ (F6)"
        onActionClick={() => setOpenModal(true)}
        onRowClick={(row) => {
          setSelectedReceipt(row)
          setOpenDetailModal(true)
        }}
      />

      {/* Detail Modal */}
      <Dialog open={openDetailModal} onOpenChange={setOpenDetailModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">รายละเอียดใบเสร็จ</span>
              เลขที่ {selectedReceipt?.receipt_no}
            </DialogTitle>
          </DialogHeader>
          {selectedReceipt && (
            <div className="space-y-2 text-xs py-2">
              <div className="grid grid-cols-2 gap-2 bg-muted/30 p-2.5 rounded">
                <div>ลูกค้า: <strong>{selectedReceipt.customer_name}</strong></div>
                <div>รหัส: <span className="font-mono">{selectedReceipt.customer_code}</span></div>
                <div>วันที่รับเงิน: <span className="font-mono">{selectedReceipt.receipt_date}</span></div>
                <div>วิธีการชำระ: <strong>{selectedReceipt.payment_type_name}</strong></div>
                {selectedReceipt.bank_code && <div>ธนาคาร: {selectedReceipt.bank_code}</div>}
                {selectedReceipt.cheque_no && <div>เลขที่เช็ค: <span className="font-mono">{selectedReceipt.cheque_no}</span></div>}
                <div>ใบกำกับภาษี: <span className="font-mono">{selectedReceipt.invoice_no}</span></div>
                <div>ยอดเงิน: <strong className="text-emerald-700 font-mono">{formatCurrency(selectedReceipt.amount_paid)} บาท</strong></div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setOpenDetailModal(false)}>
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: ออกใบเสร็จรับเงินใหม่ */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">ARM210</span>
              ออกใบเสร็จรับเงิน อ้างถึงใบกำกับภาษี (Official Receipt)
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-4 gap-2 text-xs py-1">
            <div className="col-span-2">
              <Label className="text-[11px] text-muted-foreground">รหัสลูกค้า</Label>
              <div className="flex gap-1 mt-1">
                <Input
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value)}
                  placeholder="เช่น 2406010"
                  className="h-7 text-xs font-mono"
                />
                <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={handleSearchInvoices}>
                  ค้นหา
                </Button>
              </div>
            </div>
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

          {paymentType === "C" && (
            <div className="grid grid-cols-3 gap-2 text-xs p-2 bg-muted/30 rounded border">
              <div>
                <Label className="text-[11px] text-muted-foreground">รหัสธนาคาร</Label>
                <Input
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  placeholder="เช่น SSB, BBL"
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">เลขที่เช็ค</Label>
                <Input
                  value={chequeNo}
                  onChange={(e) => setChequeNo(e.target.value)}
                  placeholder="เลขที่เช็ค 7 หลัก"
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">วันที่หน้าเช็ค</Label>
                <Input
                  value={chequeDate}
                  onChange={(e) => setChequeDate(e.target.value)}
                  placeholder="DD/MM/YY"
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
            </div>
          )}

          {/* List of unpaid invoices */}
          <div className="border rounded text-xs max-h-52 overflow-auto">
            <table className="w-full text-left">
              <thead className="bg-muted/60 sticky top-0 text-[11px] text-muted-foreground">
                <tr className="border-b h-7">
                  <th className="w-8 px-2 text-center">เลือก</th>
                  <th className="px-2">เลขที่ใบกำกับ</th>
                  <th className="px-2">วันที่</th>
                  <th className="px-2 text-right">ยอดคงค้าง</th>
                  <th className="px-2 text-right w-28">ยอดรับชำระ</th>
                </tr>
              </thead>
              <tbody>
                {loadingInvoices ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-muted-foreground">
                      กำลังค้นหาใบกำกับภาษี...
                    </td>
                  </tr>
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-muted-foreground">
                      กรุณากรอกรหัสลูกค้าเพื่อดึงใบกำกับภาษีค้างชำระ
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.invoice_no} className="border-b h-7 hover:bg-muted/30">
                      <td className="px-2 text-center">
                        <input
                          type="checkbox"
                          checked={!!selectedInvoices[inv.invoice_no]}
                          onChange={(e) =>
                            setSelectedInvoices((prev) => ({
                              ...prev,
                              [inv.invoice_no]: e.target.checked,
                            }))
                          }
                        />
                      </td>
                      <td className="px-2 font-mono font-medium">{inv.invoice_no}</td>
                      <td className="px-2 font-mono">{inv.invoice_date}</td>
                      <td className="px-2 text-right font-mono text-muted-foreground">
                        {formatCurrency(inv.balance_amount)}
                      </td>
                      <td className="px-2 text-right">
                        <Input
                          type="number"
                          value={paidAmounts[inv.invoice_no] ?? inv.balance_amount}
                          onChange={(e) =>
                            setPaidAmounts((prev) => ({
                              ...prev,
                              [inv.invoice_no]: parseFloat(e.target.value) || 0,
                            }))
                          }
                          className="h-6 w-24 text-xs font-mono text-right ml-auto"
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-between items-center text-xs px-1">
            <span className="text-muted-foreground">
              เลือก {invoices.filter((i) => selectedInvoices[i.invoice_no]).length} รายการ
            </span>
            <span>
              ยอดรวมรับชำระ:{" "}
              <strong className="text-emerald-700 font-mono text-sm">
                {formatCurrency(totalPaymentAmt)}
              </strong>{" "}
              บาท
            </span>
          </div>

          <DialogFooter className="gap-2">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setOpenModal(false)}>
              ยกเลิก
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={handleCreatePayment}
              disabled={submitting || invoices.length === 0}
            >
              {submitting ? "กำลังบันทึก..." : "ยืนยันรับชำระเงิน"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
