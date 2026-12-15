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
import { Glm330VoucherItem } from "./types"

interface Glm330ListStepProps {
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
  vouchers: Glm330VoucherItem[]
  total: number
  loading: boolean
  page: number
  totalPages: number
  pageSize: number
  onPageChange: (p: number) => void
  onRefresh: () => void
  onNewVoucher: () => void
  onOpenVoucher: (v: Glm330VoucherItem) => void
}

export function Glm330ListStep({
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
}: Glm330ListStepProps) {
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
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">สาขา:</span>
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
              เพิ่มใบขายทรัพย์สิน (F1)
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
            aria-label="ค้นหาเลขที่ใบขาย ผู้ซื้อ คำอธิบาย หรือรหัสทรัพย์สิน"
            className="h-7 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="shrink-0 text-[11px] text-muted-foreground">
        * ดับเบิลคลิกที่แถวเพื่อดูรายละเอียด พิมพ์ใบกำกับภาษีขายทรัพย์สิน หรือยกเลิกเอกสาร
      </div>

      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 text-[11px] font-bold">
              <TableHead className="w-10 text-center">#</TableHead>
              <TableHead className="w-20">สถานะ</TableHead>
              <TableHead className="w-24">เลขที่ใบขาย</TableHead>
              <TableHead className="w-24 text-center">วันที่ขาย</TableHead>
              <TableHead className="w-32">สาขา</TableHead>
              <TableHead>ผู้ซื้อ / ลูกค้า</TableHead>
              <TableHead>หมายเหตุ</TableHead>
              <TableHead className="w-16 text-center">จำนวน</TableHead>
              <TableHead className="w-28 text-right">ราคาขายก่อนภาษี</TableHead>
              <TableHead className="w-24 text-right">ภาษีขาย 7%</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="h-28 text-center text-xs text-slate-500">
                  กำลังโหลดรายการขายทรัพย์สิน...
                </TableCell>
              </TableRow>
            ) : vouchers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-28 text-center text-xs text-slate-400">
                  ไม่พบใบขายทรัพย์สินในช่วงวันที่ที่เลือก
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
                    {v.status === "A" ? (
                      <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-700 text-[10px]">ปกติ</Badge>
                    ) : (
                      <Badge variant="outline" className="border-rose-300 bg-rose-50 text-rose-700 text-[10px]">ยกเลิก</Badge>
                    )}
                  </TableCell>
                  <TableCell className="font-mono font-bold text-rose-700">{v.doc_no}</TableCell>
                  <TableCell className="text-center font-mono">{v.doc_date}</TableCell>
                  <TableCell className="truncate max-w-32">{v.branch_code} — {v.branch_name}</TableCell>
                  <TableCell className="truncate max-w-44">{v.customer_code} {v.customer_name ? `— ${v.customer_name}` : ""}</TableCell>
                  <TableCell className="truncate max-w-44">{v.description || "-"}</TableCell>
                  <TableCell className="text-center font-mono">{v.line_count}</TableCell>
                  <TableCell className="text-right font-mono font-bold">{formatCurrency(v.total_price)}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(v.total_vat)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="shrink-0 flex items-center justify-between text-xs text-muted-foreground px-1">
        <span>
          แสดง {total === 0 ? 0 : (page - 1) * pageSize + 1} - {Math.min(page * pageSize, total)} จากทั้งหมด {total} รายการ
        </span>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="h-7 px-2 text-xs">
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="px-2 font-mono">หน้า {page} / {totalPages}</span>
          <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} className="h-7 px-2 text-xs">
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
