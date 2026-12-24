"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AlertCircle, Search } from "lucide-react"
import { kbFetch, fmtMoney, KbOptionsResponse, todayDmy, currentMmYy } from "../_shared/kb-utils"
import { KbLookupModal } from "../_shared/KbLookupModal"

export interface Kbm110Row {
  company_code: string
  branch_code: string
  branch_name: string
  year_yy: number
  period_mm: number
  doc_code: string
  doc_label: string
  seq_no: number
  doc_date_dmy: string
  dept_code: string
  serial_no: string
  model_code: string
  model_name: string
  color_code: string
  color_name: string
  engine_no: string
  lc_no: string
  unit_price: number
  amount: number
  app_flag: string
  description: string
  is_editable: boolean
}

interface Kbm110ModalProps {
  open: boolean
  initial: Kbm110Row | null
  opts: KbOptionsResponse | null
  onClose: () => void
  onSaved: () => void
}

export function Kbm110Modal({ open, initial, opts, onClose, onSaved }: Kbm110ModalProps) {
  const now = currentMmYy()
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [yearYy, setYearYy] = useState(String(now.yy).padStart(2, "0"))
  const [periodMm, setPeriodMm] = useState(String(now.mm).padStart(2, "0"))
  const [docCode, setDocCode] = useState("RKB")
  const [lcNo, setLcNo] = useState("")
  const [seqNo, setSeqNo] = useState("1")
  const [docDate, setDocDate] = useState(todayDmy())
  const [deptCode, setDeptCode] = useState("01")
  const [serialNo, setSerialNo] = useState("")
  const [modelInfo, setModelInfo] = useState("")
  const [colorInfo, setColorInfo] = useState("")
  const [engineNo, setEngineNo] = useState("")
  const [unitPrice, setUnitPrice] = useState(0)
  const [amount, setAmount] = useState("")
  const [description, setDescription] = useState("")
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [lookupOpen, setLookupOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setErr(null)
    if (initial) {
      setCompanyCode(initial.company_code)
      setBranchCode(initial.branch_code)
      setYearYy(String(initial.year_yy).padStart(2, "0"))
      setPeriodMm(String(initial.period_mm).padStart(2, "0"))
      setDocCode(initial.doc_code)
      setLcNo(initial.lc_no)
      setSeqNo(String(initial.seq_no))
      setDocDate(initial.doc_date_dmy || todayDmy())
      setDeptCode(initial.dept_code || "01")
      setSerialNo(initial.serial_no)
      setModelInfo(`${initial.model_code} ${initial.model_name}`.trim())
      setColorInfo(`${initial.color_code} ${initial.color_name}`.trim())
      setEngineNo(initial.engine_no)
      setUnitPrice(initial.unit_price)
      setAmount(String(initial.amount))
      setDescription(initial.description || "")
    } else {
      setCompanyCode("99")
      setBranchCode("00")
      setYearYy(String(now.yy).padStart(2, "0"))
      setPeriodMm(String(now.mm).padStart(2, "0"))
      setDocCode("RKB")
      setLcNo("")
      setSeqNo("1")
      setDocDate(todayDmy())
      setDeptCode("01")
      setSerialNo("")
      setModelInfo("")
      setColorInfo("")
      setEngineNo("")
      setUnitPrice(0)
      setAmount("")
      setDescription("")
    }
  }, [open, initial, now.mm, now.yy])

  const readOnly = Boolean(initial && !initial.is_editable)
  const isKeyLocked = Boolean(initial)

  const handleSave = async () => {
    setSaving(true)
    setErr(null)
    try {
      await kbFetch("/kbm110", {
        method: "POST",
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          year_yy: Number(yearYy) || 0,
          period_mm: Number(periodMm) || 0,
          doc_code: docCode,
          lc_no: lcNo.trim(),
          seq_no: Number(seqNo) || 1,
          doc_date: docDate,
          dept_code: deptCode,
          serial_no: serialNo.trim(),
          amount: Number(amount) || 0,
          description: description.trim(),
        }),
      })
      onSaved()
      onClose()
    } catch (e: any) {
      setErr(e.message || "ไม่สามารถบันทึกข้อมูลได้")
    } finally {
      setSaving(false)
    }
  }

  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []
  const kbChoices = opts?.kb_types.filter((t) => t.dcd_kb3) || []

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-2xl p-4 gap-3">
          <DialogHeader className="pb-2 border-b">
            <DialogTitle className="text-sm font-bold text-slate-900">
              {readOnly ? "ดูรายละเอียดข้อมูลการโอนเงินจ่ายคืน (ประมวลผลแล้ว)" : initial ? "แก้ไขข้อมูลการโอนเงินจ่ายคืน" : "เพิ่มข้อมูลการโอนเงินจ่ายคืน"}
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">งวด (ดด/ปป)</span>
              <Input value={periodMm} onChange={(e) => setPeriodMm(e.target.value)} disabled={isKeyLocked} maxLength={2} className="h-7 w-12 text-center font-mono" />
              <span>/</span>
              <Input value={yearYy} onChange={(e) => setYearYy(e.target.value)} disabled={isKeyLocked} maxLength={2} className="h-7 w-12 text-center font-mono" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">สาขา</span>
              <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} disabled={isKeyLocked} className="h-7 flex-1 border rounded px-2 text-xs bg-white disabled:bg-slate-100">
                {branches.map((b) => (
                  <option key={b.code} value={b.code.slice(-2)}>{b.code.slice(-2)} — {b.name_th}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">ประเภท</span>
              <select value={docCode} onChange={(e) => setDocCode(e.target.value)} disabled={isKeyLocked} className="h-7 flex-1 border rounded px-2 text-xs bg-white disabled:bg-slate-100">
                {kbChoices.map((t) => (
                  <option key={t.dcd_kb3} value={t.dcd_kb3}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">เลขที่เอกสาร *</span>
              <Input value={lcNo} onChange={(e) => setLcNo(e.target.value)} disabled={isKeyLocked} className="h-7 flex-1 font-mono" />
              <Input value={seqNo} onChange={(e) => setSeqNo(e.target.value)} disabled={isKeyLocked} className="h-7 w-12 text-center font-mono" title="ลำดับ" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">วันที่เอกสาร</span>
              <Input value={docDate} onChange={(e) => setDocDate(e.target.value)} disabled={readOnly} placeholder="วว/ดด/ปป" className="h-7 flex-1 font-mono" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">แผนก</span>
              <select value={deptCode} onChange={(e) => setDeptCode(e.target.value)} disabled={readOnly} className="h-7 flex-1 border rounded px-2 text-xs bg-white disabled:bg-slate-100">
                {(opts?.departments || []).map((d) => (
                  <option key={d.code} value={d.code}>{d.code} — {d.name_th}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2 flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">เลขตัวถังรถ *</span>
              <Input value={serialNo} onChange={(e) => setSerialNo(e.target.value)} disabled={readOnly} className="h-7 flex-1 font-mono" />
              {!readOnly && (
                <Button type="button" size="sm" onClick={() => setLookupOpen(true)} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา (F2)
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-500">รุ่นรถ</span>
              <Input value={modelInfo} readOnly className="h-7 flex-1 bg-slate-50 text-slate-700" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-500">สี / เลขเครื่อง</span>
              <Input value={`${colorInfo} ${engineNo}`.trim()} readOnly className="h-7 flex-1 bg-slate-50 text-slate-700 font-mono" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-500">ราคารถยนต์</span>
              <Input value={fmtMoney(unitPrice)} readOnly className="h-7 flex-1 bg-slate-50 text-right font-mono" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">เงินจ่ายคืน *</span>
              <AS400AmountInput value={parseFloat(amount) || 0} onChange={(val) => setAmount(String(val))} disabled={readOnly} className="h-7 flex-1 text-right font-mono font-bold" />
            </div>
            <div className="col-span-2 flex items-center gap-2">
              <span className="w-24 shrink-0 font-semibold text-slate-600">หมายเหตุ</span>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} disabled={readOnly} className="h-7 flex-1" />
            </div>
          </div>

          {err && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{err}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t">
            <Button variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
              ปิด (F12)
            </Button>
            {!readOnly && (
              <Button size="sm" onClick={handleSave} disabled={saving} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <KbLookupModal
        open={lookupOpen}
        kind="vehicle"
        onClose={() => setLookupOpen(false)}
        onSelect={(v) => {
          setSerialNo(v.serial_no)
          setModelInfo(`${v.model_code} ${v.model_name}`.trim())
          setColorInfo(`${v.color_code} ${v.color_name}`.trim())
          setEngineNo(v.engine_no)
          setUnitPrice(Number(v.unit_price || 0))
        }}
      />
    </>
  )
}
