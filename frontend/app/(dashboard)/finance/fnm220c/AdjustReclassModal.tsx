"use client"

import { useState, useEffect, useMemo } from "react"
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
import {
  AlertCircle,
  Plus,
  RefreshCw,
  Save,
  Scale,
  Search,
  Trash2,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { AccountLookupModal, AccountLookupItem } from "../components/AccountLookupModal"
import { OrgLookupModal, OrgLookupItem, formatPrefixCode } from "../components/OrgLookupModal"
import { OffsetLeg, WorkingPaperRow } from "./types"

interface AdjustReclassModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode: string
  year: number
  period: number
  initialRow: WorkingPaperRow | null
  onSaved: (message: string) => void
}

export function AdjustReclassModal({
  open,
  onOpenChange,
  companyCode,
  year,
  period,
  initialRow,
  onSaved,
}: AdjustReclassModalProps) {
  const [drCr, setDrCr] = useState<"DR" | "CR">("DR")
  const [primaryAcc, setPrimaryAcc] = useState("")
  const [primaryAccName, setPrimaryAccName] = useState("")
  const [primaryPfx, setPrimaryPfx] = useState("0000")
  const [primaryOrgName, setPrimaryOrgName] = useState("")
  const [primaryAmt, setPrimaryAmt] = useState<number>(0)

  const [offsets, setOffsets] = useState<OffsetLeg[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [accLookupOpen, setAccLookupOpen] = useState(false)
  const [accTarget, setAccTarget] = useState<"PRIMARY" | string>("PRIMARY")
  const [orgLookupOpen, setOrgLookupOpen] = useState(false)
  const [orgTarget, setOrgTarget] = useState<"PRIMARY" | string>("PRIMARY")

  useEffect(() => {
    if (!open) return
    setError(null)
    if (initialRow) {
      setDrCr(initialRow.credit > 0 ? "CR" : "DR")
      setPrimaryAcc(initialRow.account_code)
      setPrimaryAccName(initialRow.account_name)
      setPrimaryPfx(initialRow.prefix_code || "0000")
      setPrimaryOrgName(initialRow.org_name || "")
      setPrimaryAmt(0)
    } else {
      setDrCr("DR")
      setPrimaryAcc("")
      setPrimaryAccName("")
      setPrimaryPfx("0000")
      setPrimaryOrgName("")
      setPrimaryAmt(0)
    }
    setOffsets([
      {
        id: "off-1",
        account_code: "",
        account_name: "",
        prefix_code: initialRow?.prefix_code || "0000",
        org_name: initialRow?.org_name || "",
        amount: 0,
      },
    ])
  }, [open, initialRow])

  const offsetSum = useMemo(
    () => offsets.reduce((sum, leg) => sum + (Number(leg.amount) || 0), 0),
    [offsets]
  )
  const remainingAmt = Math.round((primaryAmt - offsetSum) * 100) / 100
  const isBalanced = primaryAmt > 0 && Math.abs(remainingAmt) < 0.01
  const oppSide = drCr === "DR" ? "CR" : "DR"

  const handleAddOffset = () => {
    setOffsets((prev) => [
      ...prev,
      {
        id: `off-${Date.now()}-${prev.length + 1}`,
        account_code: "",
        account_name: "",
        prefix_code: primaryPfx || "0000",
        org_name: primaryOrgName || "",
        amount: remainingAmt > 0 ? remainingAmt : 0,
      },
    ])
  }

  const handleRemoveOffset = (id: string) => {
    setOffsets((prev) => (prev.length > 1 ? prev.filter((x) => x.id !== id) : prev))
  }

  const handleSelectAccount = (acc: AccountLookupItem) => {
    if (accTarget === "PRIMARY") {
      setPrimaryAcc(acc.account_code)
      setPrimaryAccName(acc.account_name)
    } else {
      setOffsets((prev) =>
        prev.map((x) =>
          x.id === accTarget ? { ...x, account_code: acc.account_code, account_name: acc.account_name } : x
        )
      )
    }
  }

  const handleSelectOrg = (org: OrgLookupItem) => {
    const pfx = (org.prefix_code || "").slice(0, 6)
    const name = org.name_th || org.name_en || ""
    if (orgTarget === "PRIMARY") {
      setPrimaryPfx(pfx)
      setPrimaryOrgName(name)
    } else {
      setOffsets((prev) =>
        prev.map((x) => (x.id === orgTarget ? { ...x, prefix_code: pfx, org_name: name } : x))
      )
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!primaryAcc.trim()) {
      setError("กรุณาระบุรหัสบัญชีหลัก")
      return
    }
    if (primaryAmt <= 0) {
      setError("กรุณาระบุจำนวนเงินปรับปรุงของบัญชีหลักให้มากกว่า 0")
      return
    }
    if (offsets.some((o) => !o.account_code.trim() || (Number(o.amount) || 0) <= 0)) {
      setError("กรุณาระบุรหัสบัญชีและจำนวนเงินให้ครบทุกบรรทัดคู่ปรับปรุง")
      return
    }
    if (!isBalanced) {
      setError(`ยอดรวมคู่ปรับปรุง (${formatCurrency(offsetSum)}) ยังไม่สมดุลกับยอดบัญชีหลัก (${formatCurrency(primaryAmt)})`)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/v1/finance/working-paper/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year,
          company_code: companyCode,
          period,
          primary: {
            dr_cr: drCr,
            account_code: primaryAcc.trim(),
            prefix_code: primaryPfx.trim().replace(/-/g, ""),
            amount: Number(primaryAmt),
          },
          offsets: offsets.map((o) => ({
            account_code: o.account_code.trim(),
            prefix_code: o.prefix_code.trim().replace(/-/g, ""),
            amount: Number(o.amount),
          })),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถบันทึกรายการปรับปรุงได้")
      onSaved(json.message || "บันทึกรายการปรับปรุงกระดาษทำการสมดุลเรียบร้อยแล้ว")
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
          className="max-w-4xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
        >
          <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
            <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
              <Scale className="h-4 w-4 text-emerald-400" />
              <span>ปรับปรุง / โอนย้ายรายการบนกระดาษทำการ (สมดุลเดบิต-เครดิต)</span>
            </DialogTitle>
            <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
              บริษัท {companyCode} • ปีบัญชี {String(year).padStart(2, "0")} • งวดที่ {String(period).padStart(2, "0")}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0 overflow-auto p-4 space-y-3">
              {error && (
                <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Primary Leg */}
              <div className="border border-slate-200 rounded-md p-3 bg-slate-50/60 space-y-2">
                <div className="text-xs font-bold text-slate-800">
                  1. ข้อมูลบัญชีหลักที่ต้องการปรับปรุง
                </div>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-3 flex items-center gap-2 min-w-0">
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

                  <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                      รหัสบัญชี
                    </label>
                    <Input
                      value={primaryAcc}
                      onChange={(e) => setPrimaryAcc(e.target.value)}
                      placeholder="เช่น 1-1-01-000"
                      className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-red-700 bg-white"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setAccTarget("PRIMARY")
                        setAccLookupOpen(true)
                      }}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      <Search className="h-3.5 w-3.5 mr-1" />
                      ค้นหา
                    </Button>
                  </div>

                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                      จำนวนเงิน
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      min={0}
                      value={primaryAmt}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setPrimaryAmt(parseFloat(e.target.value) || 0)}
                      className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-right bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                      หน่วยงาน
                    </label>
                    <Input
                      value={primaryPfx}
                      onChange={(e) => setPrimaryPfx(e.target.value)}
                      maxLength={6}
                      placeholder="0000"
                      className="h-7 w-24 text-xs font-mono bg-white"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setOrgTarget("PRIMARY")
                        setOrgLookupOpen(true)
                      }}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      <Search className="h-3.5 w-3.5 mr-1" />
                      ค้นหา
                    </Button>
                    <span className="text-[11px] text-slate-500 truncate">
                      {primaryOrgName || formatPrefixCode(primaryPfx)}
                    </span>
                  </div>

                  <div className="md:col-span-6 text-xs text-slate-600 truncate px-2 py-1 bg-white rounded border border-slate-200 h-7 flex items-center">
                    ชื่อบัญชี: {primaryAccName || "—"}
                  </div>
                </div>
              </div>

              {/* Offset Legs */}
              <div className="border border-slate-200 rounded-md p-3 bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    2. บัญชีคู่ปรับปรุงฝั่งตรงข้าม ({oppSide === "DR" ? "เดบิต DR" : "เครดิต CR"})
                  </span>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-slate-600">
                      ยอดคงเหลือที่ต้องจัดสรร:{" "}
                      <span className={`font-mono font-bold ${isBalanced ? "text-emerald-600" : "text-rose-600"}`}>
                        {formatCurrency(remainingAmt)}
                      </span>
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAddOffset}
                      className="h-7 px-2.5 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" />
                      เพิ่มคู่ปรับปรุง
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  {offsets.map((leg, idx) => (
                    <div
                      key={leg.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center border border-slate-200 rounded p-2 bg-slate-50/40"
                    >
                      <div className="md:col-span-1 text-center font-mono text-xs font-bold text-slate-500">
                        #{idx + 1}
                      </div>
                      <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
                        <Input
                          value={leg.account_code}
                          onChange={(e) =>
                            setOffsets((prev) =>
                              prev.map((x) => (x.id === leg.id ? { ...x, account_code: e.target.value } : x))
                            )
                          }
                          placeholder="รหัสบัญชีคู่ปรับปรุง"
                          className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-red-700 bg-white"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setAccTarget(leg.id)
                            setAccLookupOpen(true)
                          }}
                          className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                        >
                          <Search className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                        <Input
                          value={leg.prefix_code}
                          onChange={(e) =>
                            setOffsets((prev) =>
                              prev.map((x) => (x.id === leg.id ? { ...x, prefix_code: e.target.value } : x))
                            )
                          }
                          maxLength={6}
                          placeholder="หน่วยงาน"
                          className="h-7 flex-1 min-w-0 text-xs font-mono bg-white"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setOrgTarget(leg.id)
                            setOrgLookupOpen(true)
                          }}
                          className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                        >
                          <Search className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                        <Input
                          type="number"
                          step="0.01"
                          min={0}
                          value={leg.amount}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setOffsets((prev) =>
                              prev.map((x) =>
                                x.id === leg.id ? { ...x, amount: parseFloat(e.target.value) || 0 } : x
                              )
                            )
                          }
                          className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-right bg-white"
                        />
                      </div>

                      <div className="md:col-span-1 flex justify-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={offsets.length <= 1}
                          onClick={() => handleRemoveOffset(leg.id)}
                          className="h-7 w-7 p-0 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      {leg.account_name && (
                        <div className="md:col-span-12 text-[11px] text-slate-500 pl-6 truncate">
                          {leg.account_name} {leg.org_name ? `• ${leg.org_name}` : ""}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-between gap-2 shrink-0">
              <div className="text-xs font-mono">
                {isBalanced ? (
                  <span className="text-emerald-700 font-bold">สมดุล 100% ({formatCurrency(primaryAmt)})</span>
                ) : (
                  <span className="text-rose-600 font-semibold">
                    ยอดคงเหลือต้องเป็น 0.00 (ปัจจุบัน {formatCurrency(remainingAmt)})
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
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
                  disabled={saving || !isBalanced}
                  className="h-7 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
                >
                  {saving ? <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
                  บันทึกรายการสมดุล
                </Button>
              </div>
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
