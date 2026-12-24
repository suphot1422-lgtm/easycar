"use client"

import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertCircle, Check } from "lucide-react"
import { BankOption } from "./types"

interface Crm220Edit172ModalProps {
  open: boolean
  docNo: number
  companyCode: string
  branchCode: string
  docYear: number
  stdBanks: BankOption[]
  initialBank?: string
  initialCheque?: string
  onClose: () => void
  onSaved: (msg: string) => void
}

export function Crm220Edit172Modal({
  open,
  docNo,
  companyCode,
  branchCode,
  docYear,
  stdBanks,
  initialBank = "",
  initialCheque = "",
  onClose,
  onSaved,
}: Crm220Edit172ModalProps) {
  const [bankCode, setBankCode] = useState(initialBank)
  const [chequeNo, setChequeNo] = useState(initialCheque)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!open) return
    setBankCode(initialBank || "")
    setChequeNo(initialCheque || "")
    setError("")
  }, [open, initialBank, initialCheque])

  const handleSubmit = async () => {
    if (!bankCode.trim() || !chequeNo.trim()) {
      setError("กรุณาระบุรหัสธนาคารมาตรฐานและเลขที่เช็ค/อ้างอิงให้ครบถ้วน")
      return
    }
    setSaving(true)
    setError("")
    try {
      const res = await fetch(`/api/car/crm220c/deposits/${docNo}/edit-172`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bank_code: bankCode.trim(),
          cheque_no: chequeNo.trim(),
          company_code: companyCode,
          branch_code: branchCode,
          doc_year: docYear,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.detail || "บันทึกข้อมูลไม่สำเร็จ")
        return
      }
      onSaved(data?.message || "แก้ไขข้อมูลธนาคาร/เลขที่เช็คเรียบร้อยแล้ว")
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 bg-slate-800 text-white">
          <DialogTitle className="text-sm font-bold">
            แก้ไขธนาคาร/เลขที่เช็ค ใบรับเงินเลขที่ {docNo} (F9)
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 w-28 shrink-0 text-right">
              รหัสธนาคาร <span className="text-rose-500">*</span>
            </label>
            <select
              value={bankCode}
              onChange={(e) => { setError(""); setBankCode(e.target.value) }}
              className="h-7 flex-1 min-w-0 px-1.5 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="">-- เลือกธนาคารมาตรฐาน --</option>
              {stdBanks.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 w-28 shrink-0 text-right">
              เลขเช็ค/อ้างอิง <span className="text-rose-500">*</span>
            </label>
            <Input
              value={chequeNo}
              maxLength={18}
              onChange={(e) => { setError(""); setChequeNo(e.target.value) }}
              placeholder="สูงสุด 18 ตัวอักษร"
              className="h-7 flex-1 font-mono text-xs"
            />
          </div>
          {error && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
        <DialogFooter className="px-4 py-2 bg-slate-50 border-t">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={saving} className="h-7 text-xs">
            ยกเลิก (F12)
          </Button>
          <Button type="button" size="sm" onClick={handleSubmit} disabled={saving} className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white">
            <Check className="w-3.5 h-3.5 mr-1" /> {saving ? "กำลังบันทึก..." : "บันทึก"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
