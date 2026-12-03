"use client"

import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import type { Crm200Options } from "./types"

interface Crm200FilterBarProps {
  options: Crm200Options
  companyCode: string
  branchCode: string
  departmentCode: string
  fromDate: string
  toDate: string
  docStatus: "ALL" | "ACTIVE" | "CANCELLED"
  actionMode: "ALL" | "PENDING" | "CUT"
  searchTerm: string
  totalCount: number
  pendingCount: number
  cutCount: number
  onCompanyChange: (val: string) => void
  onBranchChange: (val: string) => void
  onDepartmentChange: (val: string) => void
  onFromDateChange: (val: string) => void
  onToDateChange: (val: string) => void
  onDocStatusChange: (val: "ALL" | "ACTIVE" | "CANCELLED") => void
  onActionModeChange: (val: "ALL" | "PENDING" | "CUT") => void
  onSearchChange: (val: string) => void
}

export function Crm200FilterBar({
  options,
  companyCode,
  branchCode,
  departmentCode,
  fromDate,
  toDate,
  docStatus,
  actionMode,
  searchTerm,
  totalCount,
  pendingCount,
  cutCount,
  onCompanyChange,
  onBranchChange,
  onDepartmentChange,
  onFromDateChange,
  onToDateChange,
  onDocStatusChange,
  onActionModeChange,
  onSearchChange,
}: Crm200FilterBarProps) {
  const filteredBranches = options.branches.filter(
    (b) => companyCode === "ALL" || b.company_code === companyCode
  )

  return (
    <div className="px-3.5 py-2 border-b border-border/60 bg-muted/10 shrink-0 text-xs space-y-2">
      {/* แถวที่ 1: บริษัท · สาขา · แผนก */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">บริษัท:</span>
          <select
            value={companyCode}
            onChange={(e) => onCompanyChange(e.target.value)}
            className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-medium"
          >
            <option value="ALL">ทั้งหมด</option>
            {options.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">สาขา:</span>
          <select
            value={branchCode}
            onChange={(e) => onBranchChange(e.target.value)}
            className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-medium"
          >
            <option value="ALL">ทั้งหมด</option>
            {filteredBranches.map((b) => (
              <option key={b.full_code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">แผนก:</span>
          <select
            value={departmentCode}
            onChange={(e) => onDepartmentChange(e.target.value)}
            className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-medium"
          >
            <option value="ALL">ทั้งหมด</option>
            {options.departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* แถวที่ 2: ช่วงวันที่ · สถานะเอกสาร · การจัดการ · ค้นหาสด */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">ช่วงวันที่:</span>
          <div className="w-28">
            <AS400DatePicker value={fromDate} onChange={onFromDateChange} />
          </div>
          <span className="text-muted-foreground">ถึง</span>
          <div className="w-28">
            <AS400DatePicker value={toDate} onChange={onToDateChange} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">สถานะเอกสาร:</span>
          <select
            value={docStatus}
            onChange={(e) => onDocStatusChange(e.target.value as "ALL" | "ACTIVE" | "CANCELLED")}
            className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-medium cursor-pointer"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="ACTIVE">ปกติ</option>
            <option value="CANCELLED">ยกเลิก</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-muted-foreground font-medium whitespace-nowrap">การจัดการ:</span>
          <select
            value={actionMode}
            onChange={(e) => onActionModeChange(e.target.value as "ALL" | "PENDING" | "CUT")}
            className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-medium cursor-pointer"
          >
            <option value="ALL">ทั้งหมด ({totalCount})</option>
            <option value="PENDING">รอตัดคูปอง ({pendingCount})</option>
            <option value="CUT">ตัดคูปองแล้ว ({cutCount})</option>
          </select>
        </div>

        <div className="relative flex-1 min-w-[210px] max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหาเลขที่ใบขอซื้อ, ลูกค้า, เลขคัสซี, เลขคูปอง..."
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>
      </div>
    </div>
  )
}
