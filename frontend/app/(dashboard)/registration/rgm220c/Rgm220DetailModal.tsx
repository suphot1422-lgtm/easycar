"use client"

import React, { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { AlertCircle, Car, Edit2, Printer, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { ClearanceVoucherDetail, fmtMoney } from "./types"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: ClearanceVoucherDetail | null
  loading: boolean
  onPrint: () => void
  onEdit: (detail: ClearanceVoucherDetail) => void
  onCancelled: (message: string) => void
}

export function Rgm220DetailModal({
  open,
  onOpenChange,
  detail,
  loading,
  onPrint,
  onEdit,
  onCancelled,
}: Props) {
  const [tab, setTab] = useState<"cars" | "gl" | "cheque">("cars")
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)

  const h = detail?.header

  useEffect(() => {
    if (!open || !detail || !h) return
    const onKey = (e: KeyboardEvent) => {
      if (confirmCancel) {
        if (e.key === "Escape") { e.preventDefault(); setConfirmCancel(false) }
        return
      }
      if (e.key === "F3") {
        e.preventDefault()
        onOpenChange(false)
      } else if (e.key === "F8") {
        e.preventDefault()
        onPrint()
      } else if (e.key === "F5" && h.is_editable) {
        e.preventDefault()
        onOpenChange(false)
        onEdit(detail)
      } else if (e.key === "F21" && h.is_editable) {
        e.preventDefault()
        setCancelError(null)
        setConfirmCancel(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, detail, h, confirmCancel, onOpenChange, onPrint, onEdit])

  const handleCancelVoucher = async () => {
    if (!h) return
    setCancelling(true)
    setCancelError(null)
    try {
      const res = await fetch(
        `/api/v1/registration/rgm220c/vouchers/${h.yar}/${encodeURIComponent(h.company_code)}/${encodeURIComponent(h.branch_code)}/${h.doc_no_num}/cancel`,
        { method: "POST" }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCancelError(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
        return
      }
      setConfirmCancel(false)
      onOpenChange(false)
      onCancelled(data.message || "ยกเลิกใบเคลียร์เงินเรียบร้อยแล้ว")
    } catch {
      setCancelError("เกิดข้อผิดพลาดในการเชื่อมต่อระบบ")
    } finally {
      setCancelling(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent showClose={false} className="max-w-5xl w-[94vw] p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
          <DialogHeader className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Car className="w-4 h-4 text-emerald-700" />
              รายละเอียดใบเคลียร์เงินค่าจดทะเบียน {h ? `เลขที่ ${h.doc_no}` : ""}
            </DialogTitle>
            {h && (
              <Badge
                variant="outline"
                className={cn(
                  "text-xs",
                  h.raw_status === "A"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-rose-50 text-rose-700 border-rose-200"
                )}
              >
                {h.status_label}
              </Badge>
            )}
          </DialogHeader>

          <div className="max-h-[72vh] overflow-auto p-4 space-y-3 text-xs">
            {loading || !detail || !h ? (
              <div className="py-14 text-center text-slate-400">กำลังโหลดรายละเอียด...</div>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div>
                    <span className="text-slate-500">บริษัท / สาขา:</span>
                    <div className="font-semibold text-slate-900">{h.company_code} / {h.branch_code} — {h.branch_name}</div>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่เอกสาร:</span>
                    <div className="font-mono font-semibold text-slate-900">{h.doc_date}</div>
                  </div>
                  <div>
                    <span className="text-slate-500">ประเภท / สถานที่จด:</span>
                    <div className="font-semibold text-slate-900">{h.reg_type_label} • {h.place_label}</div>
                  </div>
                  <div>
                    <span className="text-slate-500">รวมจ่ายจริง ({detail.lines.length} คัน):</span>
                    <div className="font-mono font-bold text-emerald-700 text-sm">{fmtMoney(h.total_amount)} บาท</div>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={tab === "cars" ? "default" : "outline"}
                    className={cn("h-7 text-xs", tab === "cars" && "bg-slate-900 text-white")}
                    onClick={() => setTab("cars")}
                  >
                    รายการรถจดทะเบียน ({detail.lines.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={tab === "gl" ? "default" : "outline"}
                    className={cn("h-7 text-xs", tab === "gl" && "bg-slate-900 text-white")}
                    onClick={() => setTab("gl")}
                  >
                    รายการลงบัญชี ({detail.gl_lines.length})
                  </Button>
                  {detail.cheque && (
                    <Button
                      type="button"
                      size="sm"
                      variant={tab === "cheque" ? "default" : "outline"}
                      className={cn("h-7 text-xs", tab === "cheque" && "bg-slate-900 text-white")}
                      onClick={() => setTab("cheque")}
                    >
                      ข้อมูลเช็คจ่าย
                    </Button>
                  )}
                </div>

                {tab === "cars" && (
                  <div className="overflow-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-200">
                          <th className="px-2 py-1.5 text-center">#</th>
                          <th className="px-2 py-1.5 text-left">ลูกค้า</th>
                          <th className="px-2 py-1.5 text-left">เลขตัวถัง</th>
                          <th className="px-2 py-1.5 text-center">ทะเบียน / จังหวัด</th>
                          <th className="px-2 py-1.5 text-center">ใบเสร็จขนส่ง</th>
                          <th className="px-2 py-1.5 text-right">ยอดใบสั่งขาย</th>
                          <th className="px-2 py-1.5 text-right">ค่าจดทะเบียน</th>
                          <th className="px-2 py-1.5 text-right">อื่นๆ</th>
                          <th className="px-2 py-1.5 text-right">รวมจ่ายจริง</th>
                          <th className="px-2 py-1.5 text-right">ส่วนต่าง</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.lines.map((ln, idx) => (
                          <tr key={ln.seq_no} className="border-b border-slate-100">
                            <td className="px-2 py-1.5 text-center font-mono text-slate-500">{idx + 1}</td>
                            <td className="px-2 py-1.5">{ln.customer_code} — {ln.customer_name}</td>
                            <td className="px-2 py-1.5 font-mono">{ln.chassis_no}</td>
                            <td className="px-2 py-1.5 text-center">{ln.plate_no || "-"} ({ln.province_name})</td>
                            <td className="px-2 py-1.5 text-center font-mono">
                              {ln.receipt_book || ln.receipt_no ? `${ln.receipt_book}/${ln.receipt_no}` : "-"} {ln.receipt_date}
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono">{fmtMoney(ln.co_amt)}</td>
                            <td className="px-2 py-1.5 text-right font-mono">{fmtMoney(ln.reg_amt)}</td>
                            <td className="px-2 py-1.5 text-right font-mono">{fmtMoney(ln.other_amt)}</td>
                            <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-700">{fmtMoney(ln.total_amt)}</td>
                            <td className="px-2 py-1.5 text-right font-mono">{fmtMoney(ln.margin_amt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {tab === "gl" && (
                  <div className="overflow-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-200">
                          <th className="px-2 py-1.5 text-center">ลำดับ</th>
                          <th className="px-2 py-1.5 text-center">รหัสบัญชี</th>
                          <th className="px-2 py-1.5 text-left">ชื่อบัญชี</th>
                          <th className="px-2 py-1.5 text-left">คำอธิบาย</th>
                          <th className="px-2 py-1.5 text-right">เดบิต</th>
                          <th className="px-2 py-1.5 text-right">เครดิต</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.gl_lines.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                              ไม่มีรายการลงบัญชีแยกประเภท
                            </td>
                          </tr>
                        ) : (
                          detail.gl_lines.map((g) => (
                            <tr key={g.seq} className="border-b border-slate-100">
                              <td className="px-2 py-1.5 text-center font-mono">{g.seq}</td>
                              <td className="px-2 py-1.5 text-center font-mono font-bold">{g.account_code}</td>
                              <td className="px-2 py-1.5">{g.account_name}</td>
                              <td className="px-2 py-1.5">{g.narrative}</td>
                              <td className="px-2 py-1.5 text-right font-mono">{g.debit > 0 ? fmtMoney(g.debit) : "-"}</td>
                              <td className="px-2 py-1.5 text-right font-mono">{g.credit > 0 ? fmtMoney(g.credit) : "-"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {tab === "cheque" && detail.cheque && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div><span className="text-slate-500">วันที่เช็ค:</span> <div className="font-mono font-semibold">{detail.cheque.cheque_date}</div></div>
                    <div><span className="text-slate-500">ธนาคาร:</span> <div className="font-semibold">{detail.cheque.bank_code ? `${detail.cheque.bank_code} — ${detail.cheque.bank_name || ""}` : "-"}</div></div>
                    <div><span className="text-slate-500">เลขที่เช็ค:</span> <div className="font-mono font-semibold">{detail.cheque.cheque_no || "-"}</div></div>
                    <div><span className="text-slate-500">จำนวนเงิน:</span> <div className="font-mono font-bold text-emerald-700">{fmtMoney(detail.cheque.amount)} บาท</div></div>
                  </div>
                )}
              </>
            )}
          </div>

          <DialogFooter className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {h?.is_editable && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 gap-1"
                  onClick={() => { setCancelError(null); setConfirmCancel(true) }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ยกเลิกเอกสาร (F21)
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {detail && (
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={onPrint}>
                  <Printer className="w-3.5 h-3.5" />
                  พิมพ์ใบเคลียร์เงิน (F8)
                </Button>
              )}
              {detail && h?.is_editable && (
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
                  onClick={() => { onOpenChange(false); onEdit(detail) }}
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  แก้ไขเอกสาร (F5)
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
                ปิด (F3)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <DialogContent showClose={false} className="max-w-md p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
          <DialogHeader className="px-5 py-3 bg-rose-50 border-b border-rose-200">
            <DialogTitle className="text-sm font-bold text-rose-900">ยืนยันการยกเลิกใบเคลียร์เงิน</DialogTitle>
          </DialogHeader>
          <div className="p-5 space-y-3 text-xs text-slate-700">
            <p>ต้องการยกเลิกใบเคลียร์เงินเลขที่ <strong>{h?.doc_no}</strong> และคืนสถานะรถกลับเข้าคิวรอเคลียร์ใช่หรือไม่?</p>
            {cancelError && (
              <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{cancelError}</span>
              </div>
            )}
          </div>
          <DialogFooter className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setConfirmCancel(false)}>ไม่ยกเลิก</Button>
            <Button type="button" size="sm" disabled={cancelling} className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white" onClick={handleCancelVoucher}>
              {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
