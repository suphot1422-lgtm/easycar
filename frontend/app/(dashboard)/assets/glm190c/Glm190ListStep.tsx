"use client"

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
import { Search, RefreshCw, ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { Glm190Record, LookupItem } from "./types"

interface Glm190ListStepProps {
  companyCode: string
  onCompanyChange: (c: string) => void
  companies: LookupItem[]
  branchCode: string
  onBranchChange: (b: string) => void
  branches: LookupItem[]
  assetGroups: LookupItem[]
  selectedGroup: string
  onGroupChange: (g: string) => void
  search: string
  onSearchChange: (s: string) => void
  records: Glm190Record[]
  totalRecords: number
  loading: boolean
  page: number
  totalPages: number
  pageSize: number
  selectedRow: number | null
  onSelectRow: (idx: number) => void
  onNewEntry: () => void
  onRefresh: () => void
  onOpenRecord: (item: Glm190Record) => void
  onPageChange: (p: number) => void
}

export function Glm190ListStep({
  companyCode,
  onCompanyChange,
  companies,
  branchCode,
  onBranchChange,
  branches,
  assetGroups,
  selectedGroup,
  onGroupChange,
  search,
  onSearchChange,
  records,
  totalRecords,
  loading,
  page,
  totalPages,
  pageSize,
  selectedRow,
  onSelectRow,
  onNewEntry,
  onRefresh,
  onOpenRecord,
  onPageChange,
}: Glm190ListStepProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="shrink-0 space-y-2">
      <div className="bg-card border border-border px-3.5 py-2 rounded-lg flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => onCompanyChange(e.target.value)}
              className="h-7 px-2 text-xs rounded border border-input bg-background font-semibold text-foreground"
            >
              {(companies.length > 0 ? companies : [{ code: "99", name: "บริษัท ระยองอีซูซุเซลส์ จำกัด" }]).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">สาขา:</span>
            <select
              value={branchCode}
              onChange={(e) => onBranchChange(e.target.value)}
              className="h-7 px-2 text-xs rounded border border-input bg-background font-semibold text-foreground"
            >
              {(branches.length > 0 ? branches : [{ code: "00", name: "สำนักงานใหญ่" }]).map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={onNewEntry}
            className="h-7 px-3 text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white shadow-xs"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            บันทึกรายการใหม่ (F6)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-500", loading && "animate-spin")} />
            รีเฟรช
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-[11px] text-muted-foreground font-semibold mr-1">หมวดทรัพย์สิน:</span>
        {[{ code: "ALL", name: "ทั้งหมด" }, ...assetGroups].map((grp) => (
          <button
            key={grp.code}
            type="button"
            onClick={() => onGroupChange(grp.code)}
            className={cn(
              "px-2.5 py-0.5 rounded-full border text-[11px] transition-colors",
              selectedGroup === grp.code
                ? "bg-rose-700 border-rose-700 text-white font-semibold"
                : "bg-card border-border text-foreground hover:border-rose-400"
            )}
          >
            {grp.code === "ALL" ? grp.name : `${grp.code} ${grp.name}`}
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="h-7 pl-8 text-xs bg-card"
          aria-label="ค้นหาข้อมูลทรัพย์สิน"
        />
      </div>

      <div className="text-[11px] text-muted-foreground">
        (ดับเบิลคลิกที่แถวเพื่อดูหรือแก้ไขแบบฟอร์มบันทึกข้อมูล หรือกด F6 เพื่อสร้างรายการใหม่)
      </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 text-[11px] border-b border-slate-200 dark:border-slate-700 font-bold">
              <TableHead className="w-10 text-center">#</TableHead>
              <TableHead className="w-24 whitespace-nowrap">เลขที่เอกสาร</TableHead>
              <TableHead className="w-24 whitespace-nowrap">วันที่ได้มา</TableHead>
              <TableHead className="w-40 whitespace-nowrap">รหัสทรัพย์สิน</TableHead>
              <TableHead className="min-w-[160px]">ชื่อทรัพย์สิน / รายการ</TableHead>
              <TableHead className="w-28 text-right whitespace-nowrap">ราคาทุน (บาท)</TableHead>
              <TableHead className="w-24 text-center whitespace-nowrap">วันที่เริ่ม</TableHead>
              <TableHead className="w-24 text-center whitespace-nowrap">วันสิ้นสุด</TableHead>
              <TableHead className="w-16 text-center whitespace-nowrap">จำนวนปี</TableHead>
              <TableHead className="w-32 text-right whitespace-nowrap">ค่าเสื่อมสะสมยกมา</TableHead>
              <TableHead className="w-24 text-center whitespace-nowrap">วันที่ยกมา</TableHead>
              <TableHead className="w-16 text-center whitespace-nowrap">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={12} className="h-32 text-center text-xs text-slate-500">
                  กำลังดึงข้อมูลทะเบียนยอดยกมา...
                </TableCell>
              </TableRow>
            ) : records.length === 0 ? (
              <TableRow>
                <TableCell colSpan={12} className="h-32 text-center text-xs text-slate-500">
                  ไม่พบข้อมูลรายการทรัพย์สินที่ตรงตามเงื่อนไข
                </TableCell>
              </TableRow>
            ) : (
              records.map((item, idx) => {
                const rowNum = (page - 1) * pageSize + idx + 1
                return (
                  <TableRow
                    key={`${item.asset_code}-${idx}`}
                    className={cn(
                      "h-8 text-xs border-b border-slate-100 dark:border-slate-800 cursor-pointer transition-colors",
                      selectedRow === idx
                        ? "bg-rose-50/70 dark:bg-rose-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    )}
                    onClick={() => onSelectRow(idx)}
                    onDoubleClick={() => onOpenRecord(item)}
                  >
                    <TableCell className="text-center font-mono text-slate-400 py-1">{rowNum}</TableCell>
                    <TableCell className="font-mono font-semibold text-rose-700 dark:text-rose-400 py-1">
                      {item.doc_no || "-"}
                    </TableCell>
                    <TableCell className="font-mono text-slate-600 dark:text-slate-400 py-1">
                      {item.doc_date || "-"}
                    </TableCell>
                    <TableCell className="font-mono font-bold text-slate-900 dark:text-slate-100 py-1 whitespace-nowrap">
                      {item.barcode || item.asset_code}
                    </TableCell>
                    <TableCell className="font-medium py-1 truncate max-w-[220px]">{item.asset_name}</TableCell>
                    <TableCell className="text-right font-mono font-semibold py-1 whitespace-nowrap">
                      {formatCurrency(item.cost)}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 py-1 whitespace-nowrap">
                      {item.start_date || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 py-1 whitespace-nowrap">
                      {item.end_date || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1 whitespace-nowrap">
                      {item.years ?? 0}
                    </TableCell>
                    <TableCell className="text-right font-mono text-rose-600 dark:text-rose-400 py-1 whitespace-nowrap">
                      {formatCurrency(item.prior_dep)}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 py-1 whitespace-nowrap">
                      {item.acc_dep_date || "-"}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-1.5 py-0 font-mono",
                          item.status === "A"
                            ? "border-emerald-500 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30"
                            : "border-rose-500 text-rose-700 bg-rose-50 dark:bg-rose-950/30"
                        )}
                      >
                        {item.status === "A" ? "ปกติ" : "ยกเลิก"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <div className="shrink-0 flex items-center justify-between text-xs text-muted-foreground pt-0.5">
        <span>
          แสดง {records.length > 0 ? (page - 1) * pageSize + 1 : 0} - {Math.min(page * pageSize, totalRecords)} จากทั้งหมด{" "}
          {totalRecords.toLocaleString()} รายการ
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="h-7 px-2 text-xs"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="font-mono px-2">
            หน้า {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="h-7 px-2 text-xs"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
