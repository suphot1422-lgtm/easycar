"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Search, RefreshCw, Printer, FileSpreadsheet, ChevronLeft, ChevronRight, LogOut } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AssetReportPrintModal, ReportPrintCol } from "../components/AssetReportPrintModal"

const PAGE_SIZE = 10

function todayAs400(): string {
  const n = new Date()
  return `${String(n.getDate()).padStart(2, "0")}/${String(n.getMonth() + 1).padStart(2, "0")}/${String(n.getFullYear()).slice(-2)}`
}

export default function GLR520CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [assetGroup, setAssetGroup] = useState("")
  const [depType, setDepType] = useState("")
  const [reportBy, setReportBy] = useState("1")
  const [reportLang, setReportLang] = useState("1")
  const [asDate, setAsDate] = useState(todayAs400)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<any | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        asset_group: assetGroup,
        as_date: asDate,
        dep_type: depType,
        report_by: reportBy,
        report_lang: reportLang,
      })
      const res = await fetch(`/api/v1/assets/glr520/report?${q.toString()}`)
      if (res.ok) {
        setData(await res.json())
        setPage(1)
      }
    } catch (err) {
      console.error("Load glr520 error:", err)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, assetGroup, asDate, depType, reportBy, reportLang])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/assets")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router])

  const items: any[] = data?.items || []
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (r) =>
        String(r.group_name || "").toLowerCase().includes(q) ||
        String(r.account_code || "").toLowerCase().includes(q) ||
        String(r.account_name || "").toLowerCase().includes(q) ||
        String(r.branch_name || "").toLowerCase().includes(q)
    )
  }, [items, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const columns: ReportPrintCol[] = [
    { header: "สาขา", key: "branch_code", align: "center" },
    { header: "หมวด", key: "group_code", align: "center" },
    { header: "รหัสบัญชี", key: "account_code", align: "center" },
    { header: "ชื่อบัญชี / หมวดทรัพย์สิน", key: "account_name" },
    { header: "จำนวน", key: "count", align: "right", format: "number" },
    { header: "ราคาทุนรวม", key: "cost", align: "right", format: "currency" },
    { header: "%", key: "rate_pct", align: "right", format: "number" },
    { header: "ค่าเสื่อมยกมา", key: "bf_acc_dep", align: "right", format: "currency" },
    { header: "มูลค่ายกมา", key: "bf_value", align: "right", format: "currency" },
    { header: "ค่าเสื่อมงวดนี้", key: "cur_period_dep", align: "right", format: "currency" },
    { header: "ค่าเสื่อมสะสมยกไป", key: "bl_acc_dep", align: "right", format: "currency" },
    { header: "มูลค่าคงเหลือ", key: "bl_value", align: "right", format: "currency" },
  ]

  const gt = data?.grand_total || { count: 0, cost: 0, bf_acc_dep: 0, bf_value: 0, cur_period_dep: 0, bl_acc_dep: 0, bl_value: 0 }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5">
        <h1 className="text-sm font-bold text-foreground">รายงานสรุปค่าเสื่อมราคาทรัพย์สินสะสม</h1>
        <p className="text-[11px] text-muted-foreground mt-0.5">สรุปราคาทุน ค่าเสื่อมราคาสะสมยกมา งวดปัจจุบัน และมูลค่าคงเหลือแยกตามสาขาและหมวดบัญชีทรัพย์สิน</p>
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3 gap-2.5">

      <div className="shrink-0 bg-card border border-border p-3 rounded-lg space-y-2.5 shadow-xs text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">บริษัท:</span>
            <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-8 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold">
              {(data?.companies || [{ code: "99", name: "บริษัท ระยองอีซูซุเซลส์ จำกัด" }]).map((c: any) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">สาขา:</span>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-8 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="">ทุกสาขา</option>
              {(data?.branches || []).map((b: any) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">หมวด:</span>
            <select value={assetGroup} onChange={(e) => setAssetGroup(e.target.value)} className="h-8 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="">ทุกหมวด</option>
              {(data?.asset_groups || []).map((g: any) => <option key={g.code} value={g.code}>{g.code} — {g.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">ณ วันที่:</span>
            <AS400DatePicker value={asDate} onChange={setAsDate} />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">ประเภท:</span>
            <select value={reportBy} onChange={(e) => setReportBy(e.target.value)} className="h-8 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold">
              <option value="1">1. รายงานสรุปมาตรฐาน</option>
              <option value="2">2. รายงานสรุปสุทธิ (หักจำหน่าย/โอนออก)</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">วิธีคำนวณ:</span>
            <select value={depType} onChange={(e) => setDepType(e.target.value)} className="h-8 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="">ทั้งหมด</option>
              <option value="2">เส้นตรง</option>
              <option value="1">ไม่คิดค่าเสื่อม</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-56">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} aria-label="ค้นหาหมวด รหัสบัญชี หรือสาขา" className="h-8 pl-8.5 text-xs" />
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={loadReport} disabled={loading} className="h-8 text-xs">
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              โหลดใหม่
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={filtered.length === 0}
              onClick={() =>
                exportReportToExcel({
                  reportCode: "สรุปค่าเสื่อมราคาสะสม",
                  reportTitle: "รายงานสรุปค่าเสื่อมราคาทรัพย์สินสะสม",
                  params: { บริษัท: companyCode, ณวันที่: asDate },
                  headers: columns.map((c) => c.header),
                  rows: filtered.map((r) => columns.map((c) => r[c.key])),
                  summary: { จำนวนรายการ: gt.count, ราคาทุนรวม: gt.cost, ค่าเสื่อมยกมา: gt.bf_acc_dep, ค่าเสื่อมงวดนี้: gt.cur_period_dep, ค่าเสื่อมสะสมยกไป: gt.bl_acc_dep, มูลค่าคงเหลือ: gt.bl_value },
                })
              }
              className="h-8 text-xs text-emerald-700 border-emerald-300"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1" />
              ส่งออกตาราง
            </Button>
            <Button type="button" size="sm" onClick={() => setPrintOpen(true)} disabled={filtered.length === 0} className="h-8 text-xs bg-slate-800 text-white">
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์รายงานฉบับเต็ม
            </Button>
          </div>
        </div>
      </div>

      <div className="shrink-0 grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
        <div className="bg-card border rounded-lg p-2.5"><div className="text-muted-foreground">จำนวนทรัพย์สินรวม</div><div className="text-base font-bold font-mono">{Number(gt.count || 0).toLocaleString()} รายการ</div></div>
        <div className="bg-card border rounded-lg p-2.5"><div className="text-muted-foreground">ราคาทุนรวม</div><div className="text-base font-bold font-mono">฿{formatCurrency(gt.cost)}</div></div>
        <div className="bg-card border rounded-lg p-2.5"><div className="text-muted-foreground">ค่าเสื่อมงวดนี้รวม</div><div className="text-base font-bold font-mono text-rose-700">฿{formatCurrency(gt.cur_period_dep)}</div></div>
        <div className="bg-card border rounded-lg p-2.5"><div className="text-muted-foreground">มูลค่าคงเหลือรวม</div><div className="text-base font-bold font-mono text-emerald-700">฿{formatCurrency(gt.bl_value)}</div></div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 text-[11px] font-bold">
              <TableHead className="w-10 text-center">#</TableHead>
              {columns.map((c) => <TableHead key={c.key} className={c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : ""}>{c.header}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={columns.length + 1} className="h-28 text-center text-xs text-slate-500">กำลังประมวลผลรายงาน...</TableCell></TableRow>
            ) : pageItems.length === 0 ? (
              <TableRow><TableCell colSpan={columns.length + 1} className="h-28 text-center text-xs text-slate-400">ไม่พบข้อมูลตามเงื่อนไขที่เลือก</TableCell></TableRow>
            ) : (
              pageItems.map((r, idx) => (
                <TableRow key={`${r.branch_code}-${r.group_code}`} className="h-8 text-xs hover:bg-rose-50/40">
                  <TableCell className="text-center font-mono text-slate-400">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                  {columns.map((c) => (
                    <TableCell key={c.key} className={cn(c.align === "right" && "text-right font-mono", c.align === "center" && "text-center font-mono")}>
                      {c.format === "currency" ? formatCurrency(Number(r[c.key]) || 0) : c.format === "number" ? Number(r[c.key] || 0).toLocaleString() : r[c.key] || "-"}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="shrink-0 flex items-center justify-between text-xs text-muted-foreground px-1">
        <span>แสดง {filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1} - {Math.min(page * PAGE_SIZE, filtered.length)} จากทั้งหมด {filtered.length} รายการ</span>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} className="h-7 px-2"><ChevronLeft className="h-3.5 w-3.5" /></Button>
          <span className="px-2 font-mono">หน้า {page} / {totalPages}</span>
          <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="h-7 px-2"><ChevronRight className="h-3.5 w-3.5" /></Button>
        </div>
      </div>
      </div>

      <AssetReportPrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        title="รายงานสรุปค่าเสื่อมราคาทรัพย์สินสะสม"
        companyName={data?.company_name_th || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
        subtitle={`ณ วันที่ ${asDate}`}
        columns={columns}
        rows={filtered}
        subtotals={(data?.subtotals_by_branch || []).map((sb: any) => ({ label: `รวมสาขา ${sb.branch_code} — ${sb.branch_name}`, values: sb }))}
        grandTotal={gt}
      />

      <footer className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">รายงานสรุปค่าเสื่อมราคาทรัพย์สินพร้อมใช้งาน</span>
        <Button type="button" variant="outline" size="sm" onClick={() => router.push("/assets")} className="h-8 px-3 text-xs"><LogOut className="h-3.5 w-3.5 mr-1.5" />ออก (F3)</Button>
      </footer>
    </div>
  )
}
