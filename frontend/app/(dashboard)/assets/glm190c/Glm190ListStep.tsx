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
    <div className="space-y-4">
      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 rounded-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => onCompanyChange(e.target.value)}
              className="h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-white"
            >
              {(companies.length > 0 ? companies : [{ code: "99", name: "บริษัท ระยองอีซูซุเซลส์ จำกัด" }]).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">สาขา:</span>
            <select
              value={branchCode}
              onChange={(e) => onBranchChange(e.target.value)}
              className="h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-white"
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
            className="h-8 px-3 text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white shadow-xs"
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
            className="h-8 px-2.5 text-xs border-slate-300 dark:border-slate-700"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-500", loading && "animate-spin")} />
            รีเฟรช
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-slate-500 font-medium mr-1">หมวดทรัพย์สิน:</span>
        {[{ code: "ALL", name: "ทั้งหมด" }, ...assetGroups].map((grp) => (
          <button
            key={grp.code}
            type="button"
            onClick={() => onGroupChange(grp.code)}
            className={cn(
              "px-2.5 py-1 rounded-full border text-[11px] transition-colors",
              selectedGroup === grp.code
                ? "bg-rose-700 border-rose-700 text-white font-semibold"
                : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-rose-400"
            )}
          >
            {grp.code === "ALL" ? grp.name : `${grp.code} ${grp.name}`}
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="h-8.5 pl-8.5 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
          aria-label="ค้นหาข้อมูลทรัพย์สิน"
        />
      </div>

      <div className="text-[11px] text-slate-500">
        (ดับเบิลคลิกที่แถวเพื่อดูหรือแก้ไขแบบฟอร์มบันทึกข้อมูล หรือกด F6 เพื่อสร้างรายการใหม่)
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900 shadow-xs">
        <Table>
          <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80">
            <TableRow className="h-8 text-[11px] border-b border-slate-200 dark:border-slate-700 font-bold">
              <TableHead className="w-12 text-center">#</TableHead>
              <TableHead className="w-24">เลขที่เอกสาร</TableHead>
              <TableHead className="w-24">วันที่ได้มา</TableHead>
              <TableHead className="w-32">รหัสทรัพย์สิน</TableHead>
              <TableHead className="min-w-[180px]">ชื่อทรัพย์สิน / รายการ</TableHead>
              <TableHead className="w-32">หมวดทรัพย์สิน</TableHead>
              <TableHead className="w-24">แผนก</TableHead>
              <TableHead className="w-28 text-right">ราคาทุน (บาท)</TableHead>
              <TableHead className="w-28 text-right">ค่าเสื่อมสะสม</TableHead>
              <TableHead className="w-28 text-right">มูลค่าคงเหลือ</TableHead>
              <TableHead className="w-20 text-center">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="h-32 text-center text-xs text-slate-500">
                  กำลังดึงข้อมูลทะเบียนยอดยกมา...
                </TableCell>
              </TableRow>
            ) : records.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="h-32 text-center text-xs text-slate-500">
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
                    <TableCell className="font-mono font-bold text-slate-900 dark:text-slate-100 py-1">
                      {item.asset_code}
                    </TableCell>
                    <TableCell className="font-medium py-1 truncate max-w-[240px]">{item.asset_name}</TableCell>
                    <TableCell className="text-slate-600 dark:text-slate-400 py-1 truncate max-w-[140px]">
                      {item.group_name}
                    </TableCell>
                    <TableCell className="text-slate-600 dark:text-slate-400 py-1 truncate max-w-[100px]">
                      {item.dept_code} {item.dept_name}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold py-1">
                      {formatCurrency(item.cost)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-rose-600 dark:text-rose-400 py-1">
                      {formatCurrency(item.acc_dep)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                      {formatCurrency(item.net_book_value)}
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

      <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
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
