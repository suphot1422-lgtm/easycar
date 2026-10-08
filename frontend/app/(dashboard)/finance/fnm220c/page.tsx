"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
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
  Plus,
  RefreshCw,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  Printer,
  FileSpreadsheet,
  ExternalLink,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AccountLookupModal, AccountLookupItem } from "../components/AccountLookupModal"

interface WorkingPaperRow {
  line_no: number
  account_code: string
  account_name: string
  unadjusted_dr: number
  unadjusted_cr: number
  adjustment_dr: number
  adjustment_cr: number
  adjusted_dr: number
  adjusted_cr: number
  income_dr: number
  income_cr: number
  balance_dr: number
  balance_cr: number
}

const PAGE_SIZE = 10

export default function FNM220CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [period, setPeriod] = useState<number>(1)
  const [data, setData] = useState<WorkingPaperRow[]>([])
  const [totals, setTotals] = useState<any>({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const printableAreaRef = useRef<HTMLDivElement>(null)

  // Adjustment Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [adjAccountCode, setAdjAccountCode] = useState("")
  const [adjAccountName, setAdjAccountName] = useState("")
  const [adjType, setAdjType] = useState<"DR" | "CR">("DR")
  const [adjAmount, setAdjAmount] = useState<string>("0.00")
  const [adjNarration, setAdjNarration] = useState("")
  const [saving, setSaving] = useState(false)
  const [actionMsg, setActionMsg] = useState<string | null>(null)

  // F4 Lookup Modal
  const [lookupOpen, setLookupOpen] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/finance/working-paper?company_code=${companyCode}&period=${period}&limit=500`)
      if (res.ok) {
        const json = await res.json()
        setData(json.items || [])
        setTotals(json.totals || {})
      } else {
        setData([])
        setTotals({})
      }
    } catch {
      setData([])
      setTotals({})
    } finally {
      setLoading(false)
    }
  }, [companyCode, period])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Global F1, F3, F5 Keydown Handler per AGENTS.md Rule 10
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/finance")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdjust()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      result = result.filter(
        (it) =>
          it.account_code.toLowerCase().includes(q) ||
          it.account_name.toLowerCase().includes(q)
      )
    }
    return result
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const handleOpenAdjust = (row?: WorkingPaperRow) => {
    if (row) {
      setAdjAccountCode(row.account_code)
      setAdjAccountName(row.account_name)
      setAdjType(row.adjustment_dr > 0 ? "DR" : row.adjustment_cr > 0 ? "CR" : "DR")
      setAdjAmount(String(row.adjustment_dr > 0 ? row.adjustment_dr : row.adjustment_cr > 0 ? row.adjustment_cr : "0.00"))
    } else {
      setAdjAccountCode("")
      setAdjAccountName("")
      setAdjType("DR")
      setAdjAmount("0.00")
    }
    setAdjNarration("")
    setDialogOpen(true)
  }

  const handleSelectAccount = (acc: AccountLookupItem) => {
    setAdjAccountCode(acc.account_code)
    setAdjAccountName(acc.account_name)
  }

  const handleSaveAdjustment = async () => {
    if (!adjAccountCode.trim()) {
      alert("กรุณาระบุรหัสบัญชีที่ต้องการปรับปรุง")
      return
    }
    const amt = parseFloat(adjAmount) || 0
    if (amt <= 0) {
      alert("กรุณาระบุจำนวนเงินที่ต้องการปรับปรุงให้ถูกต้อง")
      return
    }
    setSaving(true)
    try {
      const adjustmentEntry = {
        account_code: adjAccountCode.trim(),
        adjustment_dr: adjType === "DR" ? amt : 0.0,
        adjustment_cr: adjType === "CR" ? amt : 0.0,
        narration: adjNarration.trim(),
      }
      const res = await fetch(`/api/v1/finance/working-paper/adjust?company_code=${companyCode}&period=${period}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([adjustmentEntry]),
      })
      if (res.ok) {
        setActionMsg(`บันทึกรายการปรับปรุงบัญชี ${adjAccountCode} จำนวน ${formatCurrency(amt)} บาท เรียบร้อยแล้ว`)
        setDialogOpen(false)
        fetchData()
        setTimeout(() => setActionMsg(null), 3500)
      } else {
        alert("เกิดข้อผิดพลาดในการบันทึกรายการปรับปรุง")
      }
    } catch {
      alert("เกิดข้อผิดพลาดในการบันทึกรายการปรับปรุง")
    } finally {
      setSaving(false)
    }
  }

  const handleExportExcel = () => {
    if (filteredData.length === 0) return
    exportReportToExcel({
      reportCode: "FNM220C",
      reportTitle: "กระดาษทำการปรับปรุงงบทดลอง 8 ช่อง (Financial Working Papers)",
      params: {
        "บริษัท": companyCode,
        "งวดที่": String(period),
      },
      headers: [
        "ลำดับ",
        "รหัสบัญชี",
        "ชื่อบัญชี",
        "งบทดลองเดิม (Dr)",
        "งบทดลองเดิม (Cr)",
        "ปรับปรุง (Dr)",
        "ปรับปรุง (Cr)",
        "งบทดลองหลังปรับ (Dr)",
        "งบทดลองหลังปรับ (Cr)",
      ],
      rows: filteredData.map((r, idx) => [
        idx + 1,
        r.account_code,
        r.account_name,
        r.unadjusted_dr,
        r.unadjusted_cr,
        r.adjustment_dr,
        r.adjustment_cr,
        r.adjusted_dr,
        r.adjusted_cr,
      ]),
    })
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50/50">
      {/* Top Header Bar per AGENTS.md Rule 10 */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-slate-900 text-rose-400 shadow-sm">
            FNM220C
          </span>
          <h1 className="text-sm font-bold text-slate-900 leading-none">
            ปรับปรุงแก้ไขตัวเลขบนกระดาษทำการ (Maintain & Adjust Financial Working Papers)
          </h1>
          <Badge variant="outline" className="text-[10px] font-mono text-slate-500 border-slate-300 hidden sm:inline-flex bg-slate-50">
            ISZLIB/GLSRC (FNM220 / GSKTMM)
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <span className="text-xs text-slate-500 font-medium">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-8 text-xs border border-slate-300 rounded px-2 bg-white font-medium shadow-sm"
            >
              <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</option>
              <option value="77">77 — บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์ จก.</option>
              <option value="88">88 — บัญชีผู้บริหาร</option>
              <option value="11">11 — บริษัท เอ.ที.พร็อพเพอตี้ แลนด์ จำกัด</option>
            </select>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-xs text-slate-500 font-medium">งวด:</span>
            <select
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
              className="h-8 text-xs border border-slate-300 rounded px-2 bg-white font-mono font-semibold shadow-sm"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  งวดที่ {m}
                </option>
              ))}
            </select>
          </div>

          <Button
            variant="default"
            size="sm"
            onClick={() => handleOpenAdjust()}
            className="h-8 px-3 text-xs bg-slate-900 hover:bg-slate-800 text-white shadow-sm font-semibold"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            ปรับปรุงตัวเลข (F1)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-8 px-2.5 text-xs text-slate-700 border-slate-300 shadow-sm"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 text-slate-600 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช (F5)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 px-2.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 shadow-sm"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            Excel
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => printElement("working-paper-printable-area", "FNM220C - กระดาษทำการปรับปรุงงบทดลอง 8 ช่อง")}
            className="h-8 px-2.5 text-xs text-slate-700 border-slate-300 shadow-sm"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
            พิมพ์
          </Button>
        </div>
      </div>

      {/* Sub Header & Search */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="text-xs text-slate-600 font-medium flex items-center gap-2">
          <span>กระดาษทำการงบทดลอง 8 ช่อง (Unadjusted TB → Adjustments → Adjusted TB)</span>
          {actionMsg && (
            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-normal animate-in fade-in">
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              {actionMsg}
            </Badge>
          )}
        </div>

        <div className="relative w-64 shrink-0">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="ค้นหารหัส หรือชื่อบัญชี..."
            className="h-8 pl-8 pr-3 text-xs bg-slate-50/50 border-slate-300 focus:bg-white"
          />
        </div>
      </div>

      {/* Main Table Area */}
      <div className="flex-1 overflow-auto bg-white p-3">
        <div id="working-paper-printable-area" ref={printableAreaRef} className="rounded border border-slate-200 overflow-hidden shadow-sm bg-white">
          <Table>
            <TableHeader className="bg-slate-100 sticky top-0 z-10 border-b border-slate-200">
              <TableRow className="h-7 border-b border-slate-200 text-[11px] font-bold text-slate-700">
                <TableHead rowSpan={2} className="w-10 text-center py-1 px-1">#</TableHead>
                <TableHead rowSpan={2} className="w-32 py-1 px-2">รหัสบัญชี</TableHead>
                <TableHead rowSpan={2} className="py-1 px-2.5">ชื่อบัญชี</TableHead>
                <TableHead colSpan={2} className="text-center py-0.5 px-1 bg-slate-200/60 border-l border-r border-slate-300">
                  งบทดลองเดิม (Unadjusted TB)
                </TableHead>
                <TableHead colSpan={2} className="text-center py-0.5 px-1 bg-amber-100/60 border-r border-slate-300">
                  รายการปรับปรุง (Adjustments)
                </TableHead>
                <TableHead colSpan={2} className="text-center py-0.5 px-1 bg-emerald-100/60 border-r border-slate-300">
                  งบทดลองหลังปรับปรุง (Adjusted TB)
                </TableHead>
              </TableRow>
              <TableRow className="h-6 border-b border-slate-200 text-[10px] font-semibold text-slate-600">
                <TableHead className="w-24 text-right py-0.5 px-2 bg-slate-200/40 border-l border-slate-300">เดบิต (Dr)</TableHead>
                <TableHead className="w-24 text-right py-0.5 px-2 bg-slate-200/40 border-r border-slate-300">เครดิต (Cr)</TableHead>
                <TableHead className="w-24 text-right py-0.5 px-2 bg-amber-100/40">เดบิต (Dr)</TableHead>
                <TableHead className="w-24 text-right py-0.5 px-2 bg-amber-100/40 border-r border-slate-300">เครดิต (Cr)</TableHead>
                <TableHead className="w-24 text-right py-0.5 px-2 bg-emerald-100/40">เดบิต (Dr)</TableHead>
                <TableHead className="w-24 text-right py-0.5 px-2 bg-emerald-100/40 border-r border-slate-300">เครดิต (Cr)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-44 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังคำนวณและโหลดข้อมูลกระดาษทำการ...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการข้อมูลกระดาษทำการ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((item, idx) => {
                  const isSelected = selectedIdx === idx
                  return (
                    <TableRow
                      key={item.account_code}
                      onClick={() => setSelectedIdx(idx)}
                      onDoubleClick={() => handleOpenAdjust(item)}
                      className={`h-8 cursor-pointer text-xs border-b border-slate-100 transition-colors ${
                        isSelected ? "bg-rose-50/70" : "hover:bg-slate-50/80"
                      }`}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-400">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-red-700">
                        {item.account_code}
                      </TableCell>
                      <TableCell className="text-slate-900 font-medium">
                        {item.account_name}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-800 border-l border-slate-200">
                        {item.unadjusted_dr > 0 ? formatCurrency(item.unadjusted_dr) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-800 border-r border-slate-200">
                        {item.unadjusted_cr > 0 ? formatCurrency(item.unadjusted_cr) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-amber-700 font-semibold bg-amber-50/30">
                        {item.adjustment_dr > 0 ? formatCurrency(item.adjustment_dr) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-amber-700 font-semibold bg-amber-50/30 border-r border-slate-200">
                        {item.adjustment_cr > 0 ? formatCurrency(item.adjustment_cr) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-emerald-800 font-bold bg-emerald-50/30">
                        {item.adjusted_dr > 0 ? formatCurrency(item.adjusted_dr) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-emerald-800 font-bold bg-emerald-50/30 border-r border-slate-200">
                        {item.adjusted_cr > 0 ? formatCurrency(item.adjusted_cr) : "-"}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Sticky Bottom Single-Line Footer per Rule 10 */}
      <div className="bg-white border-t border-slate-200 px-4 py-2 flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0 text-xs shadow-md">
        <div className="flex items-center gap-4 text-slate-600">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/finance")}
            className="h-8 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shadow-sm"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>

          <div>
            รวมทั้งสิ้น:{" "}
            <span className="font-mono font-bold text-slate-900">{filteredData.length}</span>{" "}
            บัญชี
          </div>

          {totals.adjusted_dr !== undefined && (
            <div className="hidden lg:flex items-center gap-2 border-l border-slate-200 pl-4 font-mono text-[11px]">
              <span className="text-slate-500">ยอดรวมหลังปรับ:</span>
              <span className="text-emerald-700 font-bold">Dr: {formatCurrency(totals.adjusted_dr)}</span>
              <span className="text-slate-400">|</span>
              <span className="text-emerald-700 font-bold">Cr: {formatCurrency(totals.adjusted_cr)}</span>
            </div>
          )}
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">
            หน้า {page} จาก {totalPages} (แถวละ {PAGE_SIZE} รายการ)
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Modal Dialog Add Reclassification Adjustment */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md bg-white p-5">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-rose-400">
                F1
              </span>
              บันทึกรายการปรับปรุงตัวเลขบนกระดาษทำการ (Reclassification)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">รหัสบัญชี (Account Code):</label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setLookupOpen(true)}
                  className="h-6 px-1.5 text-xs text-rose-600 hover:text-rose-700 font-semibold"
                >
                  <ExternalLink className="h-3 w-3 mr-1" />
                  F4 ค้นหาผังบัญชี
                </Button>
              </div>
              <Input
                value={adjAccountCode}
                onChange={(e) => setAdjAccountCode(e.target.value)}
                placeholder="ระบุรหัสบัญชี..."
                className="h-8 text-xs font-mono font-bold bg-white border-slate-300"
              />
            </div>

            {adjAccountName && (
              <div className="p-2 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700">
                ชื่อบัญชี: <span className="font-semibold text-slate-900">{adjAccountName}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">ประเภทรายการปรับปรุง:</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "DR", label: "เดบิต (Debit / DR)" },
                  { id: "CR", label: "เครดิต (Credit / CR)" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAdjType(t.id as any)}
                    className={`h-8 text-xs rounded border transition-colors ${
                      adjType === t.id
                        ? "bg-slate-900 text-white font-bold border-slate-900"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-300"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">จำนวนเงินที่ปรับปรุง (Amount):</label>
              <Input
                type="number"
                step="0.01"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="h-8 text-xs font-mono font-bold text-right bg-white border-slate-300"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">คำอธิบายรายการ / เหตุผลการปรับปรุง:</label>
              <Input
                value={adjNarration}
                onChange={(e) => setAdjNarration(e.target.value)}
                maxLength={60}
                placeholder="เช่น ปรับปรุงจัดประเภทเจ้าหนี้การค้าระยะสั้น"
                className="h-8 text-xs bg-white border-slate-300"
              />
            </div>
          </div>

          <DialogFooter className="border-t border-slate-100 pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDialogOpen(false)}
              className="h-8 px-3 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleSaveAdjustment}
              disabled={saving}
              className="h-8 px-3 text-xs bg-slate-900 hover:bg-slate-800 text-white font-semibold"
            >
              {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
              บันทึกรายการปรับปรุง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* F4 Chart of Accounts Lookup Modal */}
      <AccountLookupModal
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        onSelect={handleSelectAccount}
        companyCode={companyCode}
        title="เลือกผังบัญชีสำหรับปรับปรุงกระดาษทำการ (F4)"
      />
    </div>
  )
}
