"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Printer, X } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { OrderDetail } from "./types"

interface Crm290PrintModalProps {
  open: boolean
  detail: OrderDetail | null
  onClose: () => void
}

export function Crm290PrintModal({ open, detail, onClose }: Crm290PrintModalProps) {
  const [isPrinting, setIsPrinting] = useState(false)

  if (!detail) return null

  const triggerIframePrint = () => {
    setIsPrinting(true)
    const printContent = document.getElementById("printable-crm290-voucher-content")
    if (!printContent) {
      window.print()
      setIsPrinting(false)
      return
    }
    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) {
      window.print()
      setIsPrinting(false)
      return
    }

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>ใบปล่อยอนุมัติขายรถยนต์ - ${detail.order_no}</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: 'Sarabun', 'Inter', sans-serif; font-size: 13px; color: #1e293b; margin: 0; padding: 0; line-height: 1.45; }
            .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
            .company { font-size: 16px; font-weight: bold; }
            .title { font-size: 17px; font-weight: bold; margin-top: 4px; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 12px; font-size: 12px; }
            .section-title { font-size: 13px; font-weight: bold; background: #f1f5f9; padding: 4px 8px; border-left: 4px solid #0284c7; margin: 10px 0 6px 0; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
            th, td { border: 1px solid #cbd5e1; padding: 4px 6px; font-size: 12px; }
            th { background: #f8fafc; font-weight: bold; text-align: left; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .signatures { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: 28px; text-align: center; font-size: 11px; }
            .sig-line { border-top: 1px solid #94a3b8; margin-top: 40px; padding-top: 4px; }
          </style>
        </head>
        <body>${printContent.innerHTML}</body>
      </html>
    `)
    doc.close()

    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
        setTimeout(() => {
          document.body.removeChild(iframe)
          setIsPrinting(false)
        }, 800)
      }, 400)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-600" />
            <span>พิมพ์ใบปล่อยอนุมัติขายรถยนต์ (เลขที่ {detail.order_no})</span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto border rounded-md p-5 bg-white text-slate-900">
          <div id="printable-crm290-voucher-content">
            <div className="header">
              <div className="company">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
              <div className="title">ใบอนุมัติ / ปล่อยอนุมัติการขายรถยนต์ (กรณีพิเศษ)</div>
            </div>

            <div className="meta-grid">
              <div><strong>เลขที่ใบสั่งจอง:</strong> {detail.order_no}</div>
              <div><strong>วันที่สั่งจอง:</strong> {detail.order_date_formatted || "-"}</div>
              <div><strong>เลขที่อนุมัติ:</strong> {detail.approval_no > 0 ? detail.approval_no : "-"}</div>
              <div><strong>วันที่อนุมัติ:</strong> {detail.approved_date_formatted || "-"}</div>
              <div><strong>ลูกค้า:</strong> {detail.customer_code} — {detail.customer_name}</div>
              <div><strong>พนักงานขาย:</strong> {detail.salesman_name || "-"}</div>
            </div>

            <div className="section-title">รายละเอียดรถยนต์และราคาขาย</div>
            <table>
              <thead>
                <tr>
                  <th>รุ่นรถยนต์</th>
                  <th>สี</th>
                  <th>เลขคัสซี</th>
                  <th>เลขเครื่อง</th>
                  <th className="text-right">ราคาขายสุทธิ</th>
                  <th className="text-right">เงินดาวน์</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{detail.model_code} — {detail.model_name}</td>
                  <td>{detail.color_name || detail.color_code}</td>
                  <td>{detail.chassis_no}</td>
                  <td>{detail.engine_no}</td>
                  <td className="text-right">{formatCurrency(detail.net_amount)}</td>
                  <td className="text-right">{formatCurrency(detail.down_payment)}</td>
                </tr>
              </tbody>
            </table>

            <div style={{ marginTop: 8, fontSize: 12 }}>
              <strong>จำนวนเงินสุทธิ (ตัวอักษร):</strong> {thaiBahtText(detail.net_amount)}
            </div>
            <div style={{ marginTop: 4, fontSize: 12 }}>
              <strong>หมายเหตุ / เหตุผล:</strong> {[detail.note1, detail.note2, detail.note3].filter(Boolean).join(" | ") || "-"}
            </div>

            <div className="signatures">
              <div><div className="sig-line">พนักงานขาย / ผู้จัดทำ</div></div>
              <div><div className="sig-line">ผู้ตรวจสอบ / ฝ่ายการเงิน</div></div>
              <div><div className="sig-line">ผู้อนุมัติ</div></div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            <X className="w-3.5 h-3.5 mr-1" /> ปิด (F12)
          </Button>
          <Button size="sm" onClick={triggerIframePrint} disabled={isPrinting} className="bg-blue-600 hover:bg-blue-700 text-white">
            <Printer className="w-3.5 h-3.5 mr-1" /> {isPrinting ? "กำลังเตรียมพิมพ์..." : "สั่งพิมพ์เอกสาร"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
