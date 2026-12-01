"use client"

import React, { useState } from "react"
import { FileText, Printer, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Apm270PrintPayload, Apm270VoucherForm } from "./Apm270VoucherForm"
import { Apm270WhtForm } from "./Apm270WhtForm"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"

interface Apm270PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: Apm270PrintPayload | null
}

export function Apm270PrintModal({ open, onOpenChange, data }: Apm270PrintModalProps) {
  const [printTab, setPrintTab] = useState<"voucher" | "wht" | "gl">("voucher")
  const [whtSubMode, setWhtSubMode] = useState<"cert50" | "pnd">("pnd")

  if (!data) return null

  const mdl = (data.tax_model || "B").toUpperCase()
  const pndName = mdl === "A" ? "ภ.ง.ด.3" : mdl === "C" ? "ภ.ง.ด.1" : mdl === "D" ? "ภ.ง.ด.2" : "ภ.ง.ด.53"

  const handleDirectPrint = () => {
    const targetId =
      printTab === "voucher"
        ? "apm270-print-voucher"
        : printTab === "wht"
          ? "apm270-print-wht"
          : "apm270-print-gl"
    const el = document.getElementById(targetId)
    if (!el) return

    const win = window.open("", "_blank", "width=900,height=1100")
    if (!win) {
      window.print()
      return
    }
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((node) => node.outerHTML)
      .join("\n")

    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>${printTab === "voucher" ? `ใบสำคัญจ่าย ${data.doc_no}` : `หนังสือรับรองหัก ณ ที่จ่าย ${data.doc_no}`}</title>
  ${styles}
  <style>
    @page { size: A4 portrait; margin: 6mm 8mm; }
    html, body { background: #fff !important; color: #000 !important; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    #${targetId} { box-shadow: none !important; border: none !important; max-width: 100% !important; margin: 0 !important; padding: 4px !important; }
  </style>
</head>
<body>${el.outerHTML}</body>
</html>`)
    win.document.close()
    setTimeout(() => {
      win.focus()
      win.print()
      win.close()
    }, 350)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl w-[95vw] h-[90vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-950">
        {/* Sticky Header with 2 Main Form Tabs */}
        <DialogHeader className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-3 flex flex-row items-center justify-between gap-3 space-y-0">
          <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
            <Printer className="w-4 h-4 text-blue-600" />
            <span>ตัวอย่างก่อนพิมพ์ — ใบจ่ายเงิน {data.doc_no}</span>
          </DialogTitle>

          <div className="flex items-center gap-2 mr-6 flex-wrap">
            <Button
              type="button"
              size="sm"
              variant={printTab === "voucher" ? "default" : "outline"}
              onClick={() => setPrintTab("voucher")}
              className={`h-7 text-xs gap-1.5 ${printTab === "voucher" ? "bg-blue-600 hover:bg-blue-700 text-white" : ""}`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>1. ใบสำคัญจ่าย</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={printTab === "wht" ? "default" : "outline"}
              onClick={() => setPrintTab("wht")}
              className={`h-7 text-xs gap-1.5 ${printTab === "wht" ? "bg-amber-600 hover:bg-amber-700 text-white" : ""}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>2. หนังสือรับรองฯ / {pndName}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={printTab === "gl" ? "default" : "outline"}
              onClick={() => setPrintTab("gl")}
              className={`h-7 text-xs gap-1.5 ${printTab === "gl" ? "bg-blue-600 hover:bg-blue-700 text-white" : ""}`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>3. รายการลงบัญชี</span>
            </Button>
          </div>
        </DialogHeader>

        {/* Sub-toggle inside Tab 2: หนังสือรับรอง 50 ทวิ vs แบบยื่น ภ.ง.ด.3 / ภ.ง.ด.53 */}
        {printTab === "wht" && (
          <div className="shrink-0 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 px-5 py-1.5 flex items-center justify-between text-xs">
            <span className="text-amber-900 dark:text-amber-200 font-semibold">เลือกรูปแบบเอกสารภาษีหัก ณ ที่จ่าย:</span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={whtSubMode === "pnd" ? "default" : "outline"}
                onClick={() => setWhtSubMode("pnd")}
                className="h-6 text-[11px] px-2.5"
              >
                แบบยื่น {pndName} (กรมสรรพากร)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={whtSubMode === "cert50" ? "default" : "outline"}
                onClick={() => setWhtSubMode("cert50")}
                className="h-6 text-[11px] px-2.5"
              >
                หนังสือรับรองฯ 50 ทวิ
              </Button>
            </div>
          </div>
        )}

        {/* Scrollable Preview Area */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {printTab === "voucher" ? (
            <Apm270VoucherForm data={data} />
          ) : printTab === "wht" ? (
            <Apm270WhtForm data={data} whtSubMode={whtSubMode} />
          ) : (
            <StandardGlPrintView
              id="apm270-print-gl"
              voucherTitle="ใบสำคัญจ่ายเงิน และรายการลงบัญชีแยกประเภท"
              docNo={data.doc_no}
              docDate={data.payment_date}
              metaLines={[
                { label: "ผู้จำหน่าย/ผู้รับเงิน", value: `${data.vendor_code} — ${data.payee_name}` },
                {
                  label: "วิธีจ่ายชำระ",
                  value: [
                    data.payment_type_name,
                    data.bank_name ? `(${data.bank_name})` : "",
                    data.cheque_no ? `เลขที่เช็ค ${data.cheque_no}` : "",
                  ]
                    .filter(Boolean)
                    .join(" "),
                },
                { label: "คำอธิบาย", value: data.narrative },
              ]}
              lines={data.gl_entries || []}
            />
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-5 py-2.5 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            {printTab === "voucher"
              ? "แบบฟอร์มที่ 1: ใบสำคัญจ่าย"
              : printTab === "gl"
                ? "แบบฟอร์มที่ 3: รายการลงบัญชีแยกประเภท"
                : whtSubMode === "cert50"
                  ? "แบบฟอร์มที่ 2: หนังสือรับรองการหักภาษี ณ ที่จ่าย (มาตรา 50 ทวิ)"
                  : `แบบฟอร์มที่ 2: แบบยื่นรายการภาษีเงินได้หัก ณ ที่จ่าย (${pndName})`}
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
              ปิดหน้าต่าง
            </Button>
            <Button type="button" size="sm" onClick={handleDirectPrint} className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
              <Printer className="w-3.5 h-3.5" />
              <span>สั่งพิมพ์เอกสาร</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
