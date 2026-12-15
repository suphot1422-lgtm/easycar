"use client"

import React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { RefreshCw, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { CompanyOption } from "../_shared/glUtils"
import { Apr410BranchOption, Apr410Criteria } from "./types"

interface Apr410CriteriaFormProps {
  criteria: Apr410Criteria
  onChange: (patch: Partial<Apr410Criteria>) => void
  years: string[]
  companies: CompanyOption[]
  branches: Apr410BranchOption[]
  loading: boolean
  onSearch: () => void
  onOpenDocLookup: (target: "from" | "to") => void
}

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
const F4_BTN =
  "bg-emerald-600 hover:bg-emerald-700 text-white h-7 px-2 text-xs shrink-0"

export function Apr410CriteriaForm({
  criteria,
  onChange,
  years,
  companies,
  branches,
  loading,
  onSearch,
  onOpenDocLookup,
}: Apr410CriteriaFormProps) {
  const parseDocNum = (raw: string): number => {
    const clean = raw.replace(/\D/g, "").slice(0, 6)
    if (!clean) return 0
    return parseInt(clean, 10) || 0
  }

  return (
    <div className="pt-2 border-t border-slate-100 dark:border-border/50 space-y-2 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <label className={LBL}>ปี</label>
          <select
            value={criteria.year}
            onChange={(e) => onChange({ year: e.target.value })}
            className={SEL}
          >
            {(years.length > 0 ? years : [criteria.year]).map((y) => (
              <option key={y} value={y}>
                25{String(Number(y) + 43).slice(-2)} ({y})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <label className={LBL}>บริษัท</label>
          <select
            value={criteria.company_code}
            onChange={(e) =>
              onChange({ company_code: e.target.value, branch_code: "" })
            }
            className={SEL}
          >
            {companies.length > 0 ? (
              companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))
            ) : (
              <option value={criteria.company_code}>{criteria.company_code}</option>
            )}
          </select>
        </div>

        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <label className={LBL}>สาขา</label>
          <select
            value={criteria.branch_code}
            onChange={(e) => onChange({ branch_code: e.target.value })}
            className={SEL}
          >
            <option value="">ทั้งหมด</option>
            {branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name || b.thai_name || b.code}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className={LBL}>รหัสเอกสารตั้งแต่</label>
          <div className="flex flex-1 min-w-0 items-center gap-1">
            <Input
              value={criteria.from_doc_code}
              maxLength={3}
              onKeyDown={(e) => {
                if (e.key === "F4") {
                  e.preventDefault()
                  onOpenDocLookup("from")
                }
              }}
              onChange={(e) =>
                onChange({ from_doc_code: e.target.value.toUpperCase() })
              }
              className="h-7 flex-1 min-w-0 text-xs font-mono uppercase bg-white dark:bg-background border-slate-300 dark:border-border"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => onOpenDocLookup("from")}
              className={F4_BTN}
              title="ค้นหารหัสเอกสาร (F4)"
            >
              <Search className="w-3 h-3 mr-1" />
              F4
            </Button>
          </div>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className={LBL}>ถึงรหัสเอกสาร</label>
          <div className="flex flex-1 min-w-0 items-center gap-1">
            <Input
              value={criteria.to_doc_code}
              maxLength={3}
              onKeyDown={(e) => {
                if (e.key === "F4") {
                  e.preventDefault()
                  onOpenDocLookup("to")
                }
              }}
              onChange={(e) =>
                onChange({ to_doc_code: e.target.value.toUpperCase() })
              }
              className="h-7 flex-1 min-w-0 text-xs font-mono uppercase bg-white dark:bg-background border-slate-300 dark:border-border"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => onOpenDocLookup("to")}
              className={F4_BTN}
              title="ค้นหารหัสเอกสาร (F4)"
            >
              <Search className="w-3 h-3 mr-1" />
              F4
            </Button>
          </div>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <label className={LBL}>เลขที่ตั้งแต่</label>
          <Input
            type="text"
            inputMode="numeric"
            value={String(criteria.from_doc_no)}
            maxLength={6}
            onFocus={(e) => e.target.select()}
            onChange={(e) => onChange({ from_doc_no: parseDocNum(e.target.value) })}
            className="h-7 flex-1 min-w-0 text-xs font-mono text-right bg-white dark:bg-background border-slate-300 dark:border-border"
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <label className={LBL}>ถึงเลขที่</label>
          <Input
            type="text"
            inputMode="numeric"
            value={String(criteria.to_doc_no)}
            maxLength={6}
            onFocus={(e) => e.target.select()}
            onChange={(e) => onChange({ to_doc_no: parseDocNum(e.target.value) })}
            className="h-7 flex-1 min-w-0 text-xs font-mono text-right bg-white dark:bg-background border-slate-300 dark:border-border"
          />
        </div>

        <div className="md:col-span-2 flex items-center justify-end gap-2 min-w-0">
          <Button
            type="button"
            size="sm"
            onClick={onSearch}
            disabled={loading}
            className="h-7 w-full px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            ค้นหาใบสำคัญ
          </Button>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        หมายเหตุ: ใส่เลขที่ตั้งแต่และถึงเลขที่เป็น 0 ทั้งคู่ เพื่อดึงใบสำคัญล่าสุดตามเงื่อนไขที่เลือก
      </p>
    </div>
  )
}
