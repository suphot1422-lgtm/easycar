"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  RefreshCw,
  LogOut,
  Search,
  Edit2,
  DownloadCloud,
  CheckCircle2,
  AlertCircle,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { Pmm110EditModal, RenewalItem } from "./Pmm110EditModal"

export default function PMM110Page() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const now = new Date()
  const curYY = now.getFullYear() % 100

  const [companies, setCompanies] = useState<{ code: string; name: string }[]>([])
  const [branches, setBranches] = useState<{ company_code: string; code: string; full_code: string; name: string }[]>([])
  const [insurers, setInsurers] = useState<{ code: string; name: string }[]>([])
  const [statuses, setStatuses] = useState<{ code: string; name: string }[]>([])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [saleMonth, setSaleMonth] = useState<string>("")
  const [saleYear, setSaleYear] = useState<string>("")
  const [trackYear, setTrackYear] = useState<string>(String(curYY))
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<RenewalItem[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [editingItem, setEditingItem] = useState<RenewalItem | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg)
    setTimeout(() => setSuccessMsg(null), 4000)
  }

  useEffect(() => {
    fetch("/api/v1/insurance/pmm110/lookups")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setCompanies(d.companies || [])
        setBranches(d.branches || [])
        setInsurers(d.insurers || [])
        setStatuses(d.statuses || [])
      })
      .catch(() => {})
  }, [])

  const fetchList = useCallback(async (autoSync = false) => {
    if (autoSync) setSyncing(true)
    else setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        status_filter: statusFilter,
        auto_sync: autoSync ? "true" : "false",
      })
      if (saleMonth) qs.set("sale_month", saleMonth)
      if (saleYear) qs.set("sale_year", saleYear)
      if (trackYear) qs.set("track_year", trackYear)
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`/api/v1/insurance/pmm110/renewals?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการสถานะต่อประกันได้")
      const json = await res.json()
      setItems(json.items || [])
      if (autoSync) {
        showSuccess(`ซิงค์ข้อมูลจากใบสั่งขายเรียบร้อยแล้ว (เพิ่มใหม่ ${json.synced || 0} รายการ)`)
      }
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาด")
    } finally {
      setLoading(false)
      setSyncing(false)
    }
  }, [companyCode, branchCode, saleMonth, saleYear, trackYear, statusFilter, search])

  useEffect(() => {
    const t = setTimeout(() => fetchList(false), 180)
    return () => clearTimeout(t)
  }, [fetchList])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editingItem) return
      if (e.key === "F3") { e.preventDefault(); clearGuard(); router.push("/insurance") }
      else if (e.key === "F5") { e.preventDefault(); fetchList(false) }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [editingItem, router, fetchList])

  const filteredBranches = branches.filter((b) => b.company_code === companyCode)

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 flex items-center justify-between">
        <div>
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">บันทึก / แก้ไข สถานะข้อมูลการต่อประกัน ปีถัดไป</h1>
          <p className="text-[11px] text-slate-500">ติดตามสถานะการต่อประกันภัยภาคสมัครใจและ พ.ร.บ. พร้อมออกเอกสารลูกหนี้อัตโนมัติเมื่ออนุมัติ</p>
        </div>
        {successMsg && (
          <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {successMsg}
          </Badge>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 space-y-1.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0">บริษัท</label>
            <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-1.5 bg-white">
              {(companies.length ? companies : [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0">สาขา</label>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-1.5 bg-white">
              <option value="ALL">ทุกสาขา</option>
              {filteredBranches.map((b) => <option key={b.full_code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-2 flex items-center gap-1">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0">เดือน/ปีขาย</label>
            <Input value={saleMonth} onChange={(e) => setSaleMonth(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="ดด" className="h-7 w-10 text-center font-mono text-xs px-1" />
            <Input value={saleYear} onChange={(e) => setSaleYear(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="ปป" className="h-7 w-10 text-center font-mono text-xs px-1" />
          </div>
          <div className="md:col-span-1 flex items-center gap-1">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0">ปีติดตาม</label>
            <Input value={trackYear} onChange={(e) => setTrackYear(e.target.value.replace(/\D/g, "").slice(0, 2))} className="h-7 w-11 text-center font-mono text-xs px-1" />
          </div>
          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0">สถานะ</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-1.5 bg-white">
              <option value="ALL">ทั้งหมด</option>
              {statuses.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-slate-400" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ลูกค้า / คัสซี..." className="h-7 pl-7 text-xs" />
            </div>
          </div>
        </div>
        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /> <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 overflow-auto p-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-xs">
          <Table className="w-full text-xs">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-8">
                <TableHead className="w-16 text-center text-[11px] font-bold">ใบอนุมัติ</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-bold">วันที่ขาย</TableHead>
                <TableHead className="text-[11px] font-bold">ลูกค้า / โทรศัพท์</TableHead>
                <TableHead className="text-[11px] font-bold">เลขคัสซี / เลขเครื่อง</TableHead>
                <TableHead className="text-[11px] font-bold">บริษัทประกัน</TableHead>
                <TableHead className="w-24 text-right text-[11px] font-bold">ทุนประกัน</TableHead>
                <TableHead className="w-24 text-right text-[11px] font-bold">เบี้ย+พ.ร.บ.</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-bold">เลขลูกหนี้</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-bold">สถานะ</TableHead>
                <TableHead className="w-16 text-center text-[11px] font-bold">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={10} className="h-32 text-center text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={10} className="h-32 text-center text-slate-400">ไม่พบรายการติดตามต่อประกัน (กด &quot;ซิงค์จากใบสั่งขาย&quot; ด้านล่างเพื่อดึงข้อมูลใหม่)</TableCell></TableRow>
              ) : (
                items.map((it) => (
                  <TableRow key={`${it.track_year}-${it.sale_year}-${it.sale_month}-${it.seq_no}`} onDoubleClick={() => setEditingItem(it)} className="h-9 cursor-pointer hover:bg-blue-50/50 border-b">
                    <TableCell className="text-center font-mono font-bold text-blue-700">{it.app_no}</TableCell>
                    <TableCell className="text-center font-mono">{it.app_date || "-"}</TableCell>
                    <TableCell>
                      <div className="font-medium text-slate-900">{it.customer_code} {it.customer_name}</div>
                      {it.phone && <div className="text-[10px] text-slate-500">{it.phone}</div>}
                    </TableCell>
                    <TableCell className="font-mono text-[11px]">
                      <div>{it.chassis_no || "-"}</div>
                      {it.engine_no && <div className="text-[10px] text-slate-500">{it.engine_no}</div>}
                    </TableCell>
                    <TableCell className="text-[11px]">{it.insurer_1 ? `${it.insurer_1} ${it.insurer_1_name}` : "-"}</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(it.sum_insured_1)}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700">{formatCurrency(it.total_1 + it.total_2)}</TableCell>
                    <TableCell className="text-center font-mono text-indigo-700">{it.voucher_no_1 > 0 ? `123-${it.voucher_no_1}` : "-"}</TableCell>
                    <TableCell className="text-center">
                      <Badge className={`text-[10px] ${it.status_1 === "4" ? "bg-emerald-100 text-emerald-800" : it.status_1 === "3" ? "bg-blue-100 text-blue-800" : it.status_1 === "1" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}`}>
                        {it.status_1_name}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <Button type="button" size="sm" variant="ghost" onClick={() => setEditingItem(it)} className="h-6 w-6 p-0 text-blue-600">
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 py-1.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" disabled={syncing || !saleMonth || !saleYear || !trackYear} onClick={() => fetchList(true)} className="h-7 px-3 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white">
            <DownloadCloud className="w-3.5 h-3.5 mr-1" /> {syncing ? "กำลังซิงค์..." : "ซิงค์ข้อมูลจากใบสั่งขาย"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => fetchList(false)} className="h-7 px-2.5 text-xs">
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F5)
          </Button>
          <span className="text-[11px] text-slate-500">รวม {items.length} รายการ</span>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => { clearGuard(); router.push("/insurance") }} className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200">
          <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
        </Button>
      </div>

      <Pmm110EditModal
        open={Boolean(editingItem)}
        onOpenChange={(o) => !o && setEditingItem(null)}
        item={editingItem}
        insurers={insurers}
        statuses={statuses}
        onSaved={(msg) => { showSuccess(msg); fetchList(false) }}
      />
    </div>
  )
}
