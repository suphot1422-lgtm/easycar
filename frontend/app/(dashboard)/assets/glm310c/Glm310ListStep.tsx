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
import { Plus, RefreshCw, Search, ChevronLeft, ChevronRight } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { Glm310VoucherItem } from "./types"

interface Glm310ListStepProps {
  companyCode: string
  onCompanyChange: (c: string) => void
  companies: { code: string; name: string }[]
  branchCode: string
  onBranchChange: (b: string) => void
  branches: { code: string; name: string }[]
  dateFrom: string
  onDateFromChange: (d: string) => void
  dateTo: string
  onDateToChange: (d: string) => void
  search: string
  onSearchChange: (s: string) => void
  vouchers: Glm310VoucherItem[]
  total: number
  loading: boolean
  page: number
  totalPages: number
  pageSize: number
  onPageChange: (p: number) => void
  onRefresh: () => void
  onNewVoucher: () => void
  onOpenVoucher: (v: Glm310VoucherItem) => void
}

export function Glm310ListStep({
  companyCode,
  onCompanyChange,
  companies,
  branchCode,
  onBranchChange,
  branches,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  search,
  onSearchChange,
  vouchers,
  total,
  loading,
  page,
  totalPages,
  pageSize,
  onPageChange,
  onRefresh,
  onNewVoucher,
  onOpenVoucher,
}: Glm310ListStepProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="shrink-0 bg-card border border-border px-3.5 py-2.5 rounded-lg space-y-2 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">บริษัท:</span>
              <select
                value={companyCode}
                onChange={(e) => onCompanyChange(e.target.value)}
                className="h-7 px-2 text-xs rounded border border-input bg-background font-semibold"
              >
                {(companies.length > 0 ? companies : [{ code: "99", name: "บริษัท ระยองอีซูซุเซลส์ จำกัด" }]).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">สาขาต้นทาง:</span>
              <select
                value={branchCode}
                onChange={(e) => onBranchChange(e.target.value)}
                className="h-7 px-2 text-xs rounded border border-input bg-background font-semibold"
              >
                <option value="">ทุกสาขา</option>
                {(branches.length > 0 ? branches : [{ code: "00", name: "สำนักงานใหญ่" }]).map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">ตั้งแต่:</span>
              <AS400DatePicker value={dateFrom} onChange={onDateFromChange} inputClassName="h-7 text-xs" />
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">ถึง:</span>
              <AS400DatePicker value={dateTo} onChange={onDateToChange} inputClassName="h-7 text-xs" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" onClick={onNewVoucher} className="h-7 px-3 text-xs bg-rose-700 hover:bg-rose-800 text-white font-semibold">
              <Plus className="h-3.5 w-3.5 mr-1" />
              เพิ่มใบโอนทรัพย์สิน (F1)
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onRefresh} disabled={loading} className="h-7 text-xs">
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรช
            </Button>
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="ค้นหาเลขที่ใบโอน คำอธิบาย หรือรหัสทรัพย์สิน"
            className="h-7 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="shrink-0 text-[11px] text-muted-foreground">
        * ดับเบิลคลิกที่แถวเพื่อดูรายละเอียด พิมพ์ใบสำคัญ หรือยกเลิกใบโอนทรัพย์สิน
      </div>

      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 text-[11px] font-bold">
              <TableHead className="w-12 text-center">#</TableHead>
              <TableHead className="w-24">สถานะ</TableHead>
              <TableHead className="w-28">เลขที่ใบโอน</TableHead>
              <TableHead className="w-24 text-center">วันที่เอกสาร</TableHead>
              <TableHead className="w-36">สาขาต้นทาง</TableHead>
              <TableHead className="w-28 text-center">ไปสาขา</TableHead>
              <TableHead>หมายเหตุ / คำอธิบาย</TableHead>
              <TableHead className="w-20 text-center">จำนวน</TableHead>
              <TableHead className="w-32 text-right">ราคาทุนรวม (บาท)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} className="h-28 text-center text-xs text-slate-500">
                  กำลังโหลดรายการใบโอนทรัพย์สิน...
                </TableCell>
              </TableRow>
            ) : vouchers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="h-28 text-center text-xs text-slate-400">
                  ไม่พบใบโอนทรัพย์สินในช่วงวันที่ที่เลือก
                </TableCell>
              </TableRow>
            ) : (
              vouchers.map((v, idx) => (
                <TableRow
                  key={`${v.branch_code}-${v.doc_no}`}
                  onDoubleClick={() => onOpenVoucher(v)}
                  className="h-8 text-xs cursor-pointer hover:bg-rose-50/40 dark:hover:bg-rose-950/20"
                >
                  <TableCell className="text-center font-mono text-slate-400">
                    {(page - 1) * pageSize + idx + 1}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] px-1.5 py-0",
                        v.status === "A" ? "bg-emerald-50 text-emerald-700 border-emerald-300" : "bg-slate-100 text-slate-500 border-slate-300"
                      )}
                    >
                      {v.status === "A" ? "ปกติ" : "ยกเลิก"}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono font-bold text-rose-700 dark:text-rose-400">{v.doc_no}</TableCell>
                  <TableCell className="text-center font-mono">{v.doc_date}</TableCell>
                  <TableCell>{v.branch_code} — {v.branch_name}</TableCell>
                  <TableCell className="text-center font-mono">{v.to_branches || "-"}</TableCell>
                  <TableCell className="truncate max-w-[260px]">{v.description || "-"}</TableCell>
                  <TableCell className="text-center font-mono">{v.line_count}</TableCell>
                  <TableCell className="text-right font-mono font-bold">{formatCurrency(v.total_cost)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="shrink-0 flex items-center justify-between text-xs text-muted-foreground">
        <span>แสดง {vouchers.length > 0 ? (page - 1) * pageSize + 1 : 0} - {Math.min(page * pageSize, total)} จาก {total} รายการ</span>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(Math.max(1, page - 1))} className="h-7 px-2">
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="font-mono px-2">หน้า {page} / {totalPages}</span>
          <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(Math.min(totalPages, page + 1))} className="h-7 px-2">
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
