"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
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
import { Search, RefreshCw, Printer, FileSpreadsheet, ChevronLeft, ChevronRight, LogOut } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AssetCardModal } from "../components/AssetCardModal"
import { AssetReportPrintModal, ReportPrintCol } from "../components/AssetReportPrintModal"

const PAGE_SIZE = 10

export default function GLR530CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [assetGroup, setAssetGroup] = useState("")
  const [depType, setDepType] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<any | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [selectedAsset, setSelectedAsset] = useState<any | null>(null)

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        asset_group: assetGroup,
        dep_type: depType,
        date_from: dateFrom,
        date_to: dateTo,
      })
      const res = await fetch(`/api/v1/assets/glr530/report?${q.toString()}`)
      if (res.ok) {
        setData(await res.json())
        setPage(1)
      }
    } catch (err) {
      console.error("Load glr530 error:", err)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, assetGroup, depType, dateFrom, dateTo])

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
        String(r.asset_code || "").toLowerCase().includes(q) ||
        String(r.asset_name || "").toLowerCase().includes(q) ||
        String(r.barcode || "").toLowerCase().includes(q) ||
        String(r.invoice_no || "").toLowerCase().includes(q)
    )
  }, [items, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const columns: ReportPrintCol[] = [
    { header: "สาขา", key: "branch_code", align: "center" },
    { header: "แผนก", key: "dept_code", align: "center" },
    { header: "วันที่เอกสาร", key: "gl_date", align: "center" },
    { header: "เลขที่ใบสำคัญ", key: "invoice_no" },
    { header: "รหัสบาร์โค้ด", key: "barcode" },
    { header: "ชื่อทรัพย์สิน", key: "asset_name" },
    { header: "ผู้ขาย", key: "vendor_code", align: "center" },
    { header: "ราคาทุน", key: "cost", align: "right", format: "currency" },
    { header: "วันที่เริ่ม", key: "start_date", align: "center" },
    { header: "วันสิ้นสุด", key: "end_date", align: "center" },
    { header: "ปี", key: "years", align: "right", format: "number" },
    { header: "ค่าเสื่อมสะสม", key: "accumulated_depreciation", align: "right", format: "currency" },
    { header: "มูลค่าคงเหลือ", key: "net_book_value", align: "right", format: "currency" },
  ]

  const gt = data?.grand_total || { count: 0, cost: 0, accumulated_depreciation: 0, net_book_value: 0 }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5">
        <h1 className="text-sm font-bold text-foreground">รายงานทะเบียนทรัพย์สินถาวร</h1>
        <p className="text-[11px] text-muted-foreground mt-0.5">ตรวจสอบรายละเอียดทะเบียนทรัพย์สิน ประวัติเอกสารซื้อ/รับโอน วันเริ่ม-สิ้นสุดอายุการใช้งาน และประวัติการจำหน่าย</p>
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
            <span className="font-semibold text-slate-600">วันที่เอกสาร:</span>
            <AS400DatePicker value={dateFrom} onChange={setDateFrom} />
            <span>ถึง</span>
            <AS400DatePicker value={dateTo} onChange={setDateTo} />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">วิธีคิดค่าเสื่อม:</span>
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
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} aria-label="ค้นหารหัส ชื่อ บาร์โค้ด หรือเลขใบสำคัญ" className="h-8 pl-8.5 text-xs" />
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
                  reportCode: "ทะเบียนทรัพย์สิน",
                  reportTitle: "รายงานทะเบียนทรัพย์สินถาวร",
                  params: { บริษัท: companyCode, สาขา: branchCode || "ทั้งหมด", หมวด: assetGroup || "ทั้งหมด" },
                  headers: columns.map((c) => c.header),
                  rows: filtered.map((r) => columns.map((c) => r[c.key])),
                  summary: { จำนวนทรัพย์สิน: gt.count, ราคาทุนรวม: gt.cost, ค่าเสื่อมสะสม: gt.accumulated_depreciation, มูลค่าคงเหลือ: gt.net_book_value },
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
        <div className="bg-card border rounded-lg p-2.5"><div className="text-muted-foreground">จำนวนทรัพย์สิน</div><div className="text-base font-bold font-mono">{filtered.length.toLocaleString()} รายการ</div></div>
        <div className="bg-card border rounded-lg p-2.5"><div className="text-muted-foreground">ราคาทุนรวม</div><div className="text-base font-bold font-mono">฿{formatCurrency(gt.cost)}</div></div>
        <div className="bg-card border rounded-lg p-2.5"><div className="text-muted-foreground">ค่าเสื่อมสะสมรวม</div><div className="text-base font-bold font-mono text-rose-700">฿{formatCurrency(gt.accumulated_depreciation)}</div></div>
        <div className="bg-card border rounded-lg p-2.5"><div className="text-muted-foreground">มูลค่าคงเหลือรวม</div><div className="text-base font-bold font-mono text-emerald-700">฿{formatCurrency(gt.net_book_value)}</div></div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 text-[11px] font-bold">
              <TableHead className="w-10 text-center">#</TableHead>
              {columns.map((c) => <TableHead key={c.key} className={c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : ""}>{c.header}</TableHead>)}
              <TableHead className="text-center">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={columns.length + 2} className="h-28 text-center text-xs text-slate-500">กำลังประมวลผลรายงาน...</TableCell></TableRow>
            ) : pageItems.length === 0 ? (
              <TableRow><TableCell colSpan={columns.length + 2} className="h-28 text-center text-xs text-slate-400">ไม่พบข้อมูลตามเงื่อนไขที่เลือก</TableCell></TableRow>
            ) : (
              pageItems.map((r, idx) => (
                <TableRow key={`${r.branch_code}-${r.asset_code}-${idx}`} onDoubleClick={() => setSelectedAsset({ ...r, company_name: data?.company_name_th })} className="h-8 text-xs cursor-pointer hover:bg-rose-50/40">
                  <TableCell className="text-center font-mono text-slate-400">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                  {columns.map((c) => (
                    <TableCell key={c.key} className={cn(c.align === "right" && "text-right font-mono", c.align === "center" && "text-center font-mono")}>
                      {c.format === "currency" ? formatCurrency(Number(r[c.key]) || 0) : c.format === "number" ? Number(r[c.key] || 0).toLocaleString() : r[c.key] || "-"}
                    </TableCell>
                  ))}
                  <TableCell className="text-center">
                    <Badge variant="outline" className="text-[10px]">{r.status === "A" ? "ปกติ" : r.status === "S" ? "ขาย" : r.status === "D" ? "ชำรุด" : "บริจาค"}</Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="shrink-0 flex items-center justify-between text-xs text-muted-foreground px-1">
        <span>แสดง {filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1} - {Math.min(page * PAGE_SIZE, filtered.length)} จากทั้งหมด {filtered.length} รายการ (ดับเบิลคลิกเพื่อดูบัตรทรัพย์สิน)</span>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} className="h-7 px-2"><ChevronLeft className="h-3.5 w-3.5" /></Button>
          <span className="px-2 font-mono">หน้า {page} / {totalPages}</span>
          <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="h-7 px-2"><ChevronRight className="h-3.5 w-3.5" /></Button>
        </div>
      </div>
      </div>

      <AssetReportPrintModal open={printOpen} onOpenChange={setPrintOpen} title="รายงานทะเบียนทรัพย์สินถาวร" companyName={data?.company_name_th || "บริษัท ระยองอีซูซุเซลส์ จำกัด"} subtitle={dateFrom || dateTo ? `ช่วงวันที่ ${dateFrom || "-"} ถึง ${dateTo || "-"}` : "ทรัพย์สินทั้งหมดในทะเบียน"} columns={columns} rows={filtered} grandTotal={gt} />
      <AssetCardModal open={selectedAsset !== null} onOpenChange={(o) => !o && setSelectedAsset(null)} asset={selectedAsset} />
      <footer className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">รายงานทะเบียนทรัพย์สินถาวรพร้อมใช้งาน</span>
        <Button type="button" variant="outline" size="sm" onClick={() => router.push("/assets")} className="h-8 px-3 text-xs"><LogOut className="h-3.5 w-3.5 mr-1.5" />ออก (F3)</Button>
      </footer>
    </div>
  )
}
