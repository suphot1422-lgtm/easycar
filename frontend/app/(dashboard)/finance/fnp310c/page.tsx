"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Archive,
  CheckCircle2,
  RefreshCw,
  LogOut,
  Search,
  AlertCircle,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { OrgLookupModal, OrgLookupItem } from "../components/OrgLookupModal"
import { FnCompanyOption, formatAccountingNumber } from "../components/FnReportView.types"

interface HistoryArchiveRow {
  id: number
  archive_type: string
  target_file: string
  company_code: string
  company_name?: string
  prefix_code: string
  period_or_year: string
  row_count: number
  total_debit: number
  total_credit: number
  created_at: string
}

export default function FNP310CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const defaultPeriod = (() => {
    const d = new Date()
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const yy = String((d.getFullYear() + 543) % 100).padStart(2, "0")
    return `${mm}${yy}`
  })()

  const [companies, setCompanies] = useState<FnCompanyOption[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [prefixCode, setPrefixCode] = useState("000000")
  const [period, setPeriod] = useState(defaultPeriod)

  const [archives, setArchives] = useState<HistoryArchiveRow[]>([])
  const [loadingList, setLoadingList] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [orgModalOpen, setOrgModalOpen] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<"prefix" | "period" | null>(null)

  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const res = await fetch("/api/v1/finance/companies")
        if (res.ok) {
          const raw = await res.json()
          const list = Array.isArray(raw) ? raw : raw.items || raw.companies || []
          const mapped: FnCompanyOption[] = list
            .map((c: any) => ({
              code: String(c.code ?? c.company_code ?? "").trim(),
              name: String(c.name ?? c.name_th ?? c.company_name ?? "").trim(),
              is_default: Boolean(c.is_default),
            }))
            .filter((c: FnCompanyOption) => c.code !== "")
          if (mapped.length > 0) {
            setCompanies(mapped)
            const def = mapped.find((c) => c.is_default || c.code === "99") || mapped[0]
            if (def?.code) setCompanyCode(def.code)
          }
        }
      } catch {
        // Fallback default company
      }
    }
    loadCompanies()
  }, [])

  const fetchArchives = useCallback(async () => {
    setLoadingList(true)
    try {
      const res = await fetch("/api/v1/finance/history-archives?archive_type=M&limit=50")
      if (res.ok) {
        const json = await res.json()
        setArchives(Array.isArray(json.items) ? json.items : [])
      }
    } catch {
      // Ignore transient error on initial list load
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    fetchArchives()
  }, [fetchArchives])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router])

  const handleRequestArchive = () => {
    setErrorMsg(null)
    setSuccessMsg(null)
    setInvalidField(null)

    const pfx = prefixCode.trim()
    const prd = period.trim()
    if (!/^[0-9A-Za-z]{6}$/.test(pfx)) {
      setInvalidField("prefix")
      setErrorMsg("กรุณาระบุรหัสหน่วยงาน 6 หลักให้ครบถ้วน")
      return
    }
    if (!/^\d{4}$/.test(prd)) {
      setInvalidField("period")
      setErrorMsg("กรุณาระบุงวดเป็นตัวเลข 4 หลัก (เช่น 1269)")
      return
    }
    setConfirmOpen(true)
  }

  const handleConfirmArchive = async () => {
    setConfirmOpen(false)
    setSubmitting(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await fetch("/api/v1/finance/close-month", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode.trim(),
          prefix_code: prefixCode.trim(),
          period: period.trim(),
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(json?.detail || json?.message || "ไม่สามารถคัดลอกข้อมูลเข้าแฟ้มประวัติประจำเดือนได้")
      }
      setSuccessMsg(
        json?.message ||
          `คัดลอกกระดาษทำการเข้าแฟ้มประวัติประจำเดือนเรียบร้อยแล้ว (${json?.row_count ?? 0} รายการ)`
      )
      fetchArchives()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึกแฟ้มประวัติประจำเดือน")
    } finally {
      setSubmitting(false)
    }
  }
  const activeCompName = companies.find((c) => c.code === companyCode)?.name || companyCode

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50/50 dark:bg-slate-950 rounded-md border border-slate-200 dark:border-slate-800">
      {/* Zero-Action Top Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0">
            <Archive className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
              คัดลอกกระดาษทำการเข้าแฟ้มประวัติประจำเดือน
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              จัดเก็บข้อมูลกระดาษทำการประจำเดือนเข้าแฟ้มประวัติถาวรแยกตามบริษัท หน่วยงาน และงวดบัญชี
            </p>
          </div>
        </div>
      </div>

      {/* Inline Horizontal h-7 Input Card */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2 shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              บริษัท
            </label>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
            >
              {companies.length === 0 ? (
                <option value="99">99 — บริษัทหลัก</option>
              ) : (
                companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              รหัสหน่วยงาน (6 หลัก)
            </label>
            <Input
              value={prefixCode}
              maxLength={6}
              onChange={(e) => {
                setPrefixCode(e.target.value)
                setInvalidField(null)
              }}
              placeholder="000000"
              className={cn(
                "h-7 flex-1 min-w-0 text-xs font-mono px-2",
                invalidField === "prefix" && "border-rose-400 bg-rose-50/40"
              )}
            />
            <Button
              type="button"
              size="sm"
              onClick={() => setOrgModalOpen(true)}
              className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
              title="ค้นหาหน่วยงาน"
            >
              <Search className="w-3.5 h-3.5" />
            </Button>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              งวด (4 หลัก เช่น 1269)
            </label>
            <Input
              value={period}
              maxLength={4}
              onChange={(e) => {
                setPeriod(e.target.value.replace(/\D/g, ""))
                setInvalidField(null)
              }}
              placeholder="1269"
              className={cn(
                "h-7 flex-1 min-w-0 text-xs font-mono px-2",
                invalidField === "period" && "border-rose-400 bg-rose-50/40"
              )}
            />
          </div>

          <div className="md:col-span-2 flex items-center justify-end">
            <Button
              type="button"
              size="sm"
              onClick={handleRequestArchive}
              disabled={submitting}
              className="h-7 w-full md:w-auto px-3 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
            >
              {submitting ? (
                <RefreshCw className="w-3.5 h-3.5 mr-1 animate-spin" />
              ) : (
                <Archive className="w-3.5 h-3.5 mr-1" />
              )}
              จัดเก็บประวัติเดือน
            </Button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* History Archive List Table */}
      <div className="flex-1 min-h-0 overflow-auto bg-white dark:bg-slate-900 p-2">
        <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-12 text-center text-[11px] font-bold py-1 px-2">#</TableHead>
                <TableHead className="text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">รหัสแฟ้มประวัติ</TableHead>
                <TableHead className="text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">บริษัท</TableHead>
                <TableHead className="text-center text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">รหัสหน่วยงาน</TableHead>
                <TableHead className="text-center text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">งวด</TableHead>
                <TableHead className="text-right text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">จำนวนรายการ</TableHead>
                <TableHead className="text-right text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">รวมเดบิต</TableHead>
                <TableHead className="text-right text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">รวมเครดิต</TableHead>
                <TableHead className="text-center text-[11px] font-bold py-1 px-2 border-l border-slate-200/80">วันเวลาที่จัดเก็บ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingList ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-36 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดประวัติการจัดเก็บ...
                  </TableCell>
                </TableRow>
              ) : archives.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-36 text-center text-xs text-slate-400">
                    ยังไม่มีรายการจัดเก็บประวัติประจำเดือน
                  </TableCell>
                </TableRow>
              ) : (
                archives.map((row, idx) => (
                  <TableRow
                    key={row.id ?? idx}
                    className="h-7 border-b border-slate-100 dark:border-slate-800 text-xs divide-x divide-slate-100 hover:bg-slate-50/70"
                  >
                    <TableCell className="text-center text-slate-500 font-mono py-1 px-2">{idx + 1}</TableCell>
                    <TableCell className="font-mono font-semibold text-slate-800 py-1 px-2">{row.target_file}</TableCell>
                    <TableCell className="py-1 px-2">
                      {row.company_code}{row.company_name ? ` — ${row.company_name}` : ""}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1 px-2">{row.prefix_code}</TableCell>
                    <TableCell className="text-center font-mono font-semibold py-1 px-2">{row.period_or_year}</TableCell>
                    <TableCell className="text-right font-mono py-1 px-2">{Number(row.row_count || 0).toLocaleString()}</TableCell>
                    <TableCell className="text-right font-mono py-1 px-2">{formatAccountingNumber(Number(row.total_debit || 0))}</TableCell>
                    <TableCell className="text-right font-mono py-1 px-2">{formatAccountingNumber(Number(row.total_credit || 0))}</TableCell>
                    <TableCell className="text-center font-mono text-slate-500 py-1 px-2">{row.created_at || "-"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0 text-xs">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={fetchArchives} disabled={loadingList} className="h-7 px-2.5 text-xs">
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loadingList && "animate-spin")} />
            รีเฟรชประวัติ
          </Button>
          <span className="text-slate-600 dark:text-slate-400 px-2 font-medium">
            ประวัติทั้งหมด <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{archives.length}</span> รายการ
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { clearGuard(); router.push("/finance") }}
          className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shrink-0"
        >
          <LogOut className="h-3.5 w-3.5 mr-1" />
          ออก (F3)
        </Button>
      </div>

      {/* In-Page Confirm Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent showClose={false} className="max-w-md p-0 overflow-hidden gap-0">
          <DialogHeader className="px-4 py-3 border-b bg-slate-50 shrink-0">
            <DialogTitle className="text-sm font-bold text-slate-900">
              ยืนยันการคัดลอกกระดาษทำการเข้าแฟ้มประวัติประจำเดือน
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              ระบบจะบันทึกสำเนาข้อมูลกระดาษทำการตามเงื่อนไขที่ระบุลงแฟ้มประวัติประจำเดือน
            </DialogDescription>
          </DialogHeader>
          <div className="p-4 space-y-2 text-xs text-slate-700">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">บริษัท:</span>
              <span className="font-semibold">{companyCode} — {activeCompName}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">รหัสหน่วยงาน:</span>
              <span className="font-mono font-semibold">{prefixCode}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">งวด (4 หลัก):</span>
              <span className="font-mono font-semibold">{period}</span>
            </div>
          </div>
          <DialogFooter className="px-4 py-2.5 border-t bg-slate-50 flex justify-end gap-2 shrink-0">
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmOpen(false)} className="h-7 px-3 text-xs">
              ยกเลิก
            </Button>
            <Button type="button" size="sm" onClick={handleConfirmArchive} className="h-7 px-3 text-xs bg-rose-600 hover:bg-rose-700 text-white">
              ยืนยันจัดเก็บ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <OrgLookupModal
        open={orgModalOpen}
        onOpenChange={setOrgModalOpen}
        companyCode={companyCode}
        onSelect={(org: OrgLookupItem) => {
          setPrefixCode(org.prefix_code)
          setInvalidField(null)
        }}
      />
    </div>
  )
}
