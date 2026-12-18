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
import { AlertCircle, PieChart, RefreshCw, Save, Search } from "lucide-react"
import { AccountLookupModal, AccountLookupItem } from "../components/AccountLookupModal"
import { OrgLookupModal, OrgLookupItem, formatPrefixCode } from "../components/OrgLookupModal"
import { WorkingPaperRow } from "./types"

interface DistributeModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode: string
  year: number
  period: number
  initialRow: WorkingPaperRow | null
  onSaved: (message: string) => void
}

export function DistributeModal({
  open,
  onOpenChange,
  companyCode,
  year,
  period,
  initialRow,
  onSaved,
}: DistributeModalProps) {
  const [mode, setMode] = useState<"F1" | "F2">("F1")
  const [drCr, setDrCr] = useState<"DR" | "CR">("DR")
  const [accountCode, setAccountCode] = useState("")
  const [accountName, setAccountName] = useState("")
  const [prefixCode, setPrefixCode] = useState("0000")
  const [orgName, setOrgName] = useState("")
  const [amount, setAmount] = useState<number>(0)
  const [distAccountCode, setDistAccountCode] = useState("")
  const [distAccountName, setDistAccountName] = useState("")

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accLookupOpen, setAccLookupOpen] = useState(false)
  const [accTarget, setAccTarget] = useState<"SRC" | "DIST">("SRC")
  const [orgLookupOpen, setOrgLookupOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setMode("F1")
    if (initialRow) {
      setDrCr(initialRow.credit > 0 ? "CR" : "DR")
      setAccountCode(initialRow.account_code)
      setAccountName(initialRow.account_name)
      setPrefixCode(initialRow.prefix_code || "0000")
      setOrgName(initialRow.org_name || "")
      setAmount(Math.abs(initialRow.cur_balance || 0))
    } else {
      setDrCr("DR")
      setAccountCode("")
      setAccountName("")
      setPrefixCode("0000")
      setOrgName("")
      setAmount(0)
    }
    setDistAccountCode("")
    setDistAccountName("")
  }, [open, initialRow])

  const handleSelectAccount = (acc: AccountLookupItem) => {
    if (accTarget === "SRC") {
      setAccountCode(acc.account_code)
      setAccountName(acc.account_name)
    } else {
      setDistAccountCode(acc.account_code)
      setDistAccountName(acc.account_name)
    }
  }

  const handleSelectOrg = (org: OrgLookupItem) => {
    setPrefixCode((org.prefix_code || "").slice(0, 6))
    setOrgName(org.name_th || org.name_en || "")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!accountCode.trim()) {
      setError("กรุณาระบุรหัสบัญชีต้นทาง")
      return
    }
    if (amount <= 0) {
      setError("กรุณาระบุจำนวนเงินปันส่วนให้มากกว่า 0")
      return
    }
    if (mode === "F2" && !distAccountCode.trim()) {
      setError("กรุณาระบุรหัสบัญชีปลายทางสำหรับการปันส่วนข้ามบัญชี")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/v1/finance/working-paper/distribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year,
          company_code: companyCode,
          period,
          mode,
          dr_cr: drCr,
          account_code: accountCode.trim(),
          prefix_code: prefixCode.trim().replace(/-/g, ""),
          amount: Number(amount),
          dist_account_code: mode === "F2" ? distAccountCode.trim() : undefined,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถปันส่วนยอดในกระดาษทำการได้")
      onSaved(json.message || "ปันส่วนยอดตามสูตรเรียบร้อยแล้ว")
      onOpenChange(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการปันส่วน")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
        <DialogContent
          showClose={false}
          className="max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
        >
          <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
            <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
              <PieChart className="h-4 w-4 text-blue-400" />
              <span>ปันส่วนยอดตามสูตรอัตราส่วนอัตโนมัติ</span>
            </DialogTitle>
            <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
              บริษัท {companyCode} • ปีบัญชี {String(year).padStart(2, "0")} • งวดที่ {String(period).padStart(2, "0")}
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
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    รูปแบบการปันส่วน
                  </label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as "F1" | "F2")}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white font-semibold"
                  >
                    <option value="F1">ปันส่วนตามรหัสบัญชีเดิม (ตาม % หน่วยงาน)</option>
                    <option value="F2">ปันส่วนเข้าสู่รหัสบัญชีปลายทาง</option>
                  </select>
                </div>

                <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    ฝั่งบัญชี
                  </label>
                  <select
                    value={drCr}
                    onChange={(e) => setDrCr(e.target.value as "DR" | "CR")}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white font-bold"
                  >
                    <option value="DR">DR — เดบิต</option>
                    <option value="CR">CR — เครดิต</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    บัญชีต้นทาง
                  </label>
                  <Input
                    value={accountCode}
                    onChange={(e) => setAccountCode(e.target.value)}
                    placeholder="เช่น 9-1-01-001"
                    className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-red-700"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setAccTarget("SRC")
                      setAccLookupOpen(true)
                    }}
                    className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    <Search className="h-3.5 w-3.5 mr-1" />
                    ค้นหา
                  </Button>
                </div>
                <div className="md:col-span-5 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                  {accountName || "—"}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    หน่วยงานต้นทาง
                  </label>
                  <Input
                    value={prefixCode}
                    onChange={(e) => setPrefixCode(e.target.value)}
                    maxLength={6}
                    placeholder="0000"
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
                </div>
                <div className="md:col-span-5 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                  {orgName || formatPrefixCode(prefixCode)}
                </div>
              </div>

              {mode === "F2" && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                      บัญชีปลายทาง
                    </label>
                    <Input
                      value={distAccountCode}
                      onChange={(e) => setDistAccountCode(e.target.value)}
                      placeholder="รหัสบัญชีปลายทาง"
                      className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-blue-700"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setAccTarget("DIST")
                        setAccLookupOpen(true)
                      }}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      <Search className="h-3.5 w-3.5 mr-1" />
                      ค้นหา
                    </Button>
                  </div>
                  <div className="md:col-span-5 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                    {distAccountName || "—"}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    จำนวนเงินปันส่วน
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    value={amount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                    className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-right"
                  />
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
                ยกเลิก (Esc)
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="h-7 px-4 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
              >
                {saving ? <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
                ยืนยันปันส่วนยอด
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AccountLookupModal
        open={accLookupOpen}
        onOpenChange={setAccLookupOpen}
        onSelect={handleSelectAccount}
        companyCode={companyCode}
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
