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
  { header: "เลขที่ใบวางบิล", key: "billing_no", width: "110px", align: "center" },
  { header: "รหัสเอกสาร", key: "doc_code", width: "80px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "ใบกำกับภาษีอ้างอิง", key: "ref_invoice_no", width: "130px", align: "center" },
  { header: "วันที่วางบิล", key: "billing_date", width: "100px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date", width: "100px", align: "center", format: "date" },
  { header: "แผนก", key: "department", width: "60px", align: "center" },
  { header: "ยอดเงิน (บาท)", key: "amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "80px", align: "center", format: "badge" },
]

export default function ARM200CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [customerCode, setCustomerCode] = useState("")
  const [billingDate, setBillingDate] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [invoices, setInvoices] = useState<any[]>([])
  const [selectedInvoices, setSelectedInvoices] = useState<Record<string, boolean>>({})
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
        // Pre-select all
        const sel: Record<string, boolean> = {}
        ;(data.items || []).forEach((inv: any) => {
          sel[inv.invoice_no] = true
        })
        setSelectedInvoices(sel)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingInvoices(false)
    }
  }

  const handleCreateBilling = async () => {
    const chosen = invoices.filter((inv) => selectedInvoices[inv.invoice_no])
    if (chosen.length === 0) {
      alert("กรุณาเลือกใบกำกับภาษีอย่างน้อย 1 รายการ")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/receipts/billing-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_code: customerCode.trim(),
          billing_date: billingDate.trim() || undefined,
          due_date: dueDate.trim() || undefined,
          items: chosen.map((inv) => ({
            invoice_no: inv.invoice_no,
            doc_code: inv.doc_code,
            amount: inv.balance_amount,
          })),
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "ออกใบวางบิลสำเร็จ")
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

  const totalSelectedAmt = invoices
    .filter((inv) => selectedInvoices[inv.invoice_no])
    .reduce((sum, inv) => sum + (Number(inv.balance_amount) || 0), 0)

  return (
    <>
      <ReceiptsReportView
        key={refreshKey}
        programCode="ARM200C"
        programTitle="ออกใบวางบิล อ้างถึงใบกำกับภาษี"
        as400Source="ISZLIB/CUSSRC/ARM200"
        endpoint="/api/v1/receipts/billing-notes"
        columns={COLUMNS}
        actionButtonLabel="ออกใบวางบิลใหม่ (F6)"
        onActionClick={() => setOpenModal(true)}
      />

      {/* Modal: ออกใบวางบิลใหม่ */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">ARM200</span>
              ออกใบวางบิล อ้างถึงใบกำกับภาษี (Billing Note)
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-3 gap-3 text-xs py-2">
            <div>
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
              <Label className="text-[11px] text-muted-foreground">วันที่วางบิล</Label>
              <Input
                value={billingDate}
                onChange={(e) => setBillingDate(e.target.value)}
                placeholder="DD/MM/YY"
                className="h-7 text-xs font-mono mt-1"
              />
            </div>
            <div>
              <Label className="text-[11px] text-muted-foreground">วันครบกำหนดชำระ</Label>
              <Input
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                placeholder="DD/MM/YY"
                className="h-7 text-xs font-mono mt-1"
              />
            </div>
          </div>

          {/* List of outstanding invoices */}
          <div className="border rounded text-xs max-h-56 overflow-auto">
            <table className="w-full text-left">
              <thead className="bg-muted/60 sticky top-0 text-[11px] text-muted-foreground">
                <tr className="border-b h-7">
                  <th className="w-8 px-2 text-center">เลือก</th>
                  <th className="px-2">เลขที่ใบกำกับ</th>
                  <th className="px-2">วันที่</th>
                  <th className="px-2 text-right">ยอดคงค้าง</th>
                </tr>
              </thead>
              <tbody>
                {loadingInvoices ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-muted-foreground">
                      กำลังค้นหาใบกำกับภาษี...
                    </td>
                  </tr>
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-muted-foreground">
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
                      <td className="px-2 text-right font-mono font-medium text-emerald-700">
                        {formatCurrency(inv.balance_amount)}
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
              ยอดรวมวางบิล:{" "}
              <strong className="text-emerald-700 font-mono text-sm">
                {formatCurrency(totalSelectedAmt)}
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
              onClick={handleCreateBilling}
              disabled={submitting || invoices.length === 0}
            >
              {submitting ? "กำลังบันทึก..." : "ยืนยันออกใบวางบิล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
