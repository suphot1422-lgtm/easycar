"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AlertCircle, BookOpen, RefreshCw, Save, Search, X } from "lucide-react"
import { AccountLookupModal, AccountLookupItem } from "../components/AccountLookupModal"
import { OrgLookupModal, OrgLookupItem } from "../components/OrgLookupModal"
import {
  ACTION_OPTIONS,
  AccountMappingItem,
  TO_COL_OPTIONS,
  VAL_RM2_OPTIONS,
} from "./types"

interface AccountFormulaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "ADD" | "EDIT"
  companyCode: string
  reportCode: string
  layoutCode: string
  lineNo: number
  lineDesc: string
  initialItem: AccountMappingItem | null
  suggestedSeqNo: number
  onSaved: () => void
}

export function AccountFormulaModal({
  open,
  onOpenChange,
  mode,
  companyCode,
  reportCode,
  layoutCode,
  lineNo,
  lineDesc,
  initialItem,
  suggestedSeqNo,
  onSaved,
}: AccountFormulaModalProps) {
  const [seqNo, setSeqNo] = useState<number>(suggestedSeqNo)
  const [startAcc, setStartAcc] = useState("")
  const [startAccName, setStartAccName] = useState("")
  const [endAcc, setEndAcc] = useState("")
  const [endAccName, setEndAccName] = useState("")
  const [actionCode, setActionCode] = useState("A")
  const [toCol, setToCol] = useState("1")
  const [valType, setValType] = useState("C")
  const [orgCode, setOrgCode] = useState("00000000")
  const [orgName, setOrgName] = useState("ทุกหน่วยงาน")
  const [status, setStatus] = useState("A")

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accLookupOpen, setAccLookupOpen] = useState(false)
  const [accLookupTarget, setAccLookupTarget] = useState<"START" | "END">("START")
  const [orgLookupOpen, setOrgLookupOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (mode === "EDIT" && initialItem) {
      setSeqNo(initialItem.seq_no)
      setStartAcc(initialItem.start_acc || "")
      setStartAccName(initialItem.start_acc_name || "")
      setEndAcc(initialItem.end_acc || "")
      setEndAccName(initialItem.end_acc_name || "")
      const rawAct = (initialItem.action_code || "A").toUpperCase()
      setActionCode(rawAct === "+" ? "A" : rawAct === "-" ? "S" : ["A", "S", "M", "D"].includes(rawAct) ? rawAct : "A")
      setToCol(["1", "2", "3", "4", "5"].includes(initialItem.to_col) ? initialItem.to_col : "1")
      setValType(["B", "C", "Y", "L", "P", "F"].includes(initialItem.val_type) ? initialItem.val_type : "C")
      setOrgCode(initialItem.org_code || "00000000")
      setOrgName(initialItem.org_name || "ทุกหน่วยงาน")
      setStatus(initialItem.status || "A")
    } else {
      setSeqNo(suggestedSeqNo)
      setStartAcc("")
      setStartAccName("")
      setEndAcc("")
      setEndAccName("")
      setActionCode("A")
      setToCol("1")
      setValType("C")
      setOrgCode("00000000")
      setOrgName("ทุกหน่วยงาน")
      setStatus("A")
    }
  }, [open, mode, initialItem, suggestedSeqNo])

  const handleSelectAccount = (acc: AccountLookupItem) => {
    if (accLookupTarget === "START") {
      setStartAcc(acc.account_code)
      setStartAccName(acc.account_name)
      if (!endAcc.trim()) {
        setEndAcc(acc.account_code)
        setEndAccName(acc.account_name)
      }
    } else {
      setEndAcc(acc.account_code)
      setEndAccName(acc.account_name)
    }
  }

  const handleSelectOrg = (org: OrgLookupItem) => {
    const cleanPfx = (org.prefix_code || "").padEnd(6, "0").slice(0, 6)
    const cmp = (org.company_code || companyCode || "99").padStart(2, "0").slice(0, 2)
    setOrgCode(`${cmp}${cleanPfx}`)
    setOrgName(org.name_th || org.name_en || "")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!startAcc.trim() || !endAcc.trim()) {
      setError("กรุณาระบุรหัสบัญชีเริ่มต้นและรหัสบัญชีสิ้นสุด")
      return
    }
    if (mode === "EDIT" && initialItem?.status === "I" && status === "I") {
      setError("ไม่สามารถแก้ไขรายการที่มีสถานะยกเลิกได้ กรุณาเปลี่ยนสถานะเป็นใช้งานก่อนบันทึก")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/v1/finance/setup/accounts?report_code=${encodeURIComponent(reportCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report_code: reportCode,
          layout_code: layoutCode,
          line_no: lineNo,
          seq_no: Number(seqNo) || suggestedSeqNo,
          start_acc: startAcc.trim(),
          end_acc: endAcc.trim(),
          action_code: actionCode,
          to_col: toCol,
          val_type: valType,
          org_code: orgCode.trim() || "00000000",
          status,
        }),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถบันทึกช่วงรหัสบัญชีได้")
      }
      onSaved()
      onOpenChange(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
        <DialogContent
          showClose={false}
          className="max-w-3xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
        >
          <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
            <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-rose-400" />
              <span>
                {mode === "ADD"
                  ? `เพิ่มช่วงรหัสบัญชี — บรรทัด ${lineNo}`
                  : `แก้ไขช่วงรหัสบัญชี — บรรทัด ${lineNo} ลำดับ ${seqNo}`}
              </span>
            </DialogTitle>
            <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
              {lineDesc || `บรรทัดที่ ${lineNo}`} • รูปแบบรายงาน {reportCode} (เลย์เอาต์ {layoutCode})
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0 overflow-auto p-4 space-y-2.5">
              {error && (
                <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    ลำดับสูตร
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={999}
                    value={seqNo}
                    disabled={mode === "EDIT"}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setSeqNo(parseInt(e.target.value, 10) || 1)}
                    className="h-7 flex-1 min-w-0 text-xs font-mono font-bold"
                  />
                </div>

                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    การคำนวณ
                  </label>
                  <select
                    value={actionCode}
                    onChange={(e) => setActionCode(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                  >
                    {ACTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    สถานะ
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                  >
                    <option value="A">A — ใช้งาน</option>
                    <option value="I">I — ยกเลิก</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    รหัสบัญชีเริ่มต้น
                  </label>
                  <Input
                    value={startAcc}
                    onChange={(e) => setStartAcc(e.target.value)}
                    placeholder="เช่น 0-1-00-000"
                    className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-red-700"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setAccLookupTarget("START")
                      setAccLookupOpen(true)
                    }}
                    className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    <Search className="h-3.5 w-3.5 mr-1" />
                    ค้นหา
                  </Button>
                </div>
                <div className="md:col-span-5 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                  {startAccName || "—"}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    รหัสบัญชีสิ้นสุด
                  </label>
                  <Input
                    value={endAcc}
                    onChange={(e) => setEndAcc(e.target.value)}
                    placeholder="เช่น 0-1-99-999"
                    className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-red-700"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setAccLookupTarget("END")
                      setAccLookupOpen(true)
                    }}
                    className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    <Search className="h-3.5 w-3.5 mr-1" />
                    ค้นหา
                  </Button>
                </div>
                <div className="md:col-span-5 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                  {endAccName || "—"}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    คอลัมน์ปลายทาง
                  </label>
                  <select
                    value={toCol}
                    onChange={(e) => setToCol(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                  >
                    {TO_COL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    ประเภทมูลค่า
                  </label>
                  <select
                    value={valType}
                    onChange={(e) => setValType(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                  >
                    {VAL_RM2_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    รหัสหน่วยงาน
                  </label>
                  <Input
                    value={orgCode}
                    onChange={(e) => setOrgCode(e.target.value)}
                    maxLength={8}
                    placeholder="00000000 (ทุกหน่วยงาน)"
                    className="h-7 flex-1 min-w-0 text-xs font-mono"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setOrgLookupOpen(true)}
                    className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    <Search className="h-3.5 w-3.5 mr-1" />
                    ค้นหา
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setOrgCode("00000000")
                      setOrgName("ทุกหน่วยงาน")
                    }}
                    className="h-7 px-2 text-xs shrink-0"
                  >
                    <X className="h-3.5 w-3.5 mr-0.5" />
                    ล้าง
                  </Button>
                </div>
                <div className="md:col-span-5 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                  {orgName || "ทุกหน่วยงาน"}
                </div>
              </div>
            </div>

            <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => onOpenChange(false)}
                className="h-7 px-3 text-xs font-semibold"
              >
                ยกเลิก (F12)
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="h-7 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
              >
                {saving ? <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
                บันทึกรหัสบัญชี
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AccountLookupModal
        open={accLookupOpen}
        onOpenChange={setAccLookupOpen}
        onSelect={handleSelectAccount}
        companyCode={companyCode || "99"}
        title={accLookupTarget === "START" ? "ค้นหารหัสบัญชีเริ่มต้น" : "ค้นหารหัสบัญชีสิ้นสุด"}
      />

      <OrgLookupModal
        open={orgLookupOpen}
        onOpenChange={setOrgLookupOpen}
        onSelect={handleSelectOrg}
        companyCode={companyCode}
      />
    </>
  )
}
