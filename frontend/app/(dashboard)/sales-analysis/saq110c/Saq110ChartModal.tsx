"use client"

import React, { useMemo, useState } from "react"
import { BarChart3 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, cn } from "@/lib/utils"
import { ALL_FKEY_TABS, SaqFKeyType } from "./types"

interface Saq110ChartModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  activeTab: SaqFKeyType | null
  items: any[]
  summaryMeta: Record<string, any>
  filterCompany: string
  filterBranch: string
  criteriaMonthYear: string
  criteriaCustomerCode: string
  criteriaCustomerName: string
}

export function Saq110ChartModal({
  open,
  onOpenChange,
  activeTab,
  items,
  summaryMeta,
  filterCompany,
  filterBranch,
  criteriaMonthYear,
  criteriaCustomerCode,
  criteriaCustomerName,
}: Saq110ChartModalProps) {
  const [chartMode, setChartMode] = useState<"primary" | "secondary">("primary")
  const tabLabel = ALL_FKEY_TABS.find((t) => t.key === activeTab)?.label || ""

  const chartData = useMemo(() => {
    if (activeTab === "F7" || activeTab === "F11") {
      const curYear = summaryMeta.current_year || "ปีนี้"
      const lastYear = summaryMeta.last_year || "ปีก่อน"
      const bars = items.map((m) => ({
        label: String(m.month_name || m.month_no).slice(0, 6),
        fullLabel: m.month_name || m.month_no,
        val1: Number(chartMode === "primary" ? (m.cur_net_amount ?? m.net_sales ?? 0) : (m.cur_sales_amount ?? m.sales_amount ?? 0)),
        val2: Number(chartMode === "primary" ? (m.last_net_amount ?? 0) : (m.last_sales_amount ?? 0)),
      }))
      const maxVal = Math.max(1, ...bars.map((b) => Math.max(Math.abs(b.val1), Math.abs(b.val2))))
      return {
        mode: "MONTHLY" as const,
        title:
          activeTab === "F11"
            ? `กราฟเปรียบเทียบยอดขายตามสินค้า (${curYear} vs ${lastYear})`
            : `กราฟเปรียบเทียบยอดขายตามลูกค้า (${curYear} vs ${lastYear})`,
        legend1: chartMode === "primary" ? `ยอดสุทธิปี ${curYear}` : `ยอดขายปี ${curYear}`,
        legend2: chartMode === "primary" ? `ยอดสุทธิปี ${lastYear}` : `ยอดขายปี ${lastYear}`,
        kpis: [
          { label: `ยอดขายสุทธิปี ${curYear}`, value: formatCurrency(summaryMeta.tot_cur_net_amount ?? summaryMeta.tot_net_sales ?? 0), cls: "bg-emerald-50 border-emerald-200 text-emerald-900" },
          { label: `ยอดขายสุทธิปี ${lastYear}`, value: formatCurrency(summaryMeta.tot_last_net_amount ?? 0), cls: "bg-amber-50 border-amber-200 text-amber-900" },
          { label: `ยอดขายรวมปี ${curYear}`, value: formatCurrency(summaryMeta.tot_cur_sales_amount ?? summaryMeta.tot_sales_amount ?? 0), cls: "bg-blue-50 border-blue-200 text-blue-900" },
          { label: `ยอดรับคืนปี ${curYear}`, value: formatCurrency(summaryMeta.tot_cur_ret_amount ?? summaryMeta.tot_ret_amount ?? 0), cls: "bg-rose-50 border-rose-200 text-rose-900" },
        ],
        bars,
        rankBars: [],
        maxVal,
      }
    }

    if (activeTab === "F8") {
      const top = [...items]
        .sort((a, b) => Number(b.sales_amount || 0) - Number(a.sales_amount || 0))
        .slice(0, 10)
      const maxVal = Math.max(
        1,
        ...top.map((r) => Math.max(Math.abs(Number(r.sales_amount || 0)), Math.abs(Number(r.profit_loss || 0))))
      )
      return {
        mode: "RANK" as const,
        title: "กราฟวิเคราะห์กำไร/ขาดทุนตามเลขที่งาน (10 อันดับแรก)",
        legend1: chartMode === "primary" ? "ยอดขาย" : "ต้นทุนขาย",
        legend2: "กำไร/ขาดทุน",
        kpis: [
          { label: "ยอดขายรวม", value: formatCurrency(summaryMeta.tot_sales_amount || 0), cls: "bg-blue-50 border-blue-200 text-blue-900" },
          { label: "ต้นทุนขายรวม", value: formatCurrency(summaryMeta.tot_cost_amount || 0), cls: "bg-amber-50 border-amber-200 text-amber-900" },
          { label: "กำไร/ขาดทุนสุทธิ", value: formatCurrency(summaryMeta.tot_profit_loss || 0), cls: "bg-emerald-50 border-emerald-200 text-emerald-900" },
          { label: "% กำไรเฉลี่ย", value: `${Number(summaryMeta.tot_margin_pct || 0).toFixed(2)}%`, cls: "bg-slate-50 border-slate-200 text-slate-900" },
        ],
        bars: [],
        rankBars: top.map((r, i) => ({
          rank: i + 1,
          code: r.serial_no,
          name: r.product_name || r.product_code,
          v1: Number(chartMode === "primary" ? r.sales_amount || 0 : r.cost_amount || 0),
          v2: Number(r.profit_loss || 0),
          pct: Number(r.margin_pct || 0),
        })),
        maxVal,
      }
    }

    if (activeTab === "F13") {
      const top = [...items].sort((a, b) => Number(b.cost_amount || 0) - Number(a.cost_amount || 0)).slice(0, 10)
      const totCost = Number(summaryMeta.total_cost_amount ?? summaryMeta.tot_cost_amount ?? 0)
      const totQty = Number(summaryMeta.total_qty1 ?? summaryMeta.tot_qty1 ?? 0)
      const maxVal = Math.max(1, ...top.map((r) => Math.abs(Number(chartMode === "primary" ? r.cost_amount || 0 : r.qty1 || 0))))
      return {
        mode: "RANK" as const,
        title: "กราฟวิเคราะห์ต้นทุนสินค้าตามเลขคัสซี (10 อันดับแรก)",
        legend1: chartMode === "primary" ? "มูลค่าต้นทุนสุทธิ" : "จำนวน (#1)",
        legend2: "จำนวน (#1)",
        kpis: [
          { label: "จำนวนรายการ", value: `${items.length.toLocaleString()} รายการ`, cls: "bg-slate-50 border-slate-200 text-slate-900" },
          { label: "จำนวนรวม (#1)", value: `${totQty.toLocaleString()} หน่วย`, cls: "bg-blue-50 border-blue-200 text-blue-900" },
          { label: "ต้นทุนสุทธิรวม", value: formatCurrency(totCost), cls: "bg-rose-50 border-rose-200 text-rose-900" },
          { label: "คัสซีสูงสุด", value: top[0]?.frame_no || "-", cls: "bg-amber-50 border-amber-200 text-amber-900" },
        ],
        bars: [],
        rankBars: top.map((r, i) => {
          const val = Number(chartMode === "primary" ? r.cost_amount || 0 : r.qty1 || 0)
          const base = chartMode === "primary" ? totCost : totQty
          return {
            rank: i + 1,
            code: r.frame_no || r.item_code || "-",
            name: `${r.item_code || ""} ${r.item_name || ""}`.trim() || "-",
            v1: val,
            v2: Number(r.qty1 || 0),
            pct: base > 0 ? (val * 100) / base : 0,
          }
        }),
        maxVal,
      }
    }

    const top = items.slice(0, 10)
    const isF9 = activeTab === "F9"
    const maxVal = Math.max(
      1,
      ...top.map((r) => Math.max(Number(r.cur_month_amt || 0), Number(r.cur_ytd_amt || 0)))
    )
    const totMonth = Number(summaryMeta.tot_cur_month_amt || 0)
    const totYtd = Number(summaryMeta.tot_cur_ytd_amt || 0)
    return {
      mode: "RANK" as const,
      title: isF9 ? "กราฟจัดอันดับยอดขายลูกค้า (10 อันดับแรก)" : "กราฟจัดอันดับยอดขายตามเลขงาน/รุ่น (10 อันดับแรก)",
      legend1: "ยอดเดือนนี้",
      legend2: "ยอดสะสมปีนี้",
      kpis: [
        { label: "จำนวนรายการ", value: `${items.length.toLocaleString()} รายการ`, cls: "bg-slate-50 border-slate-200 text-slate-900" },
        { label: "ยอดรวมเดือนนี้", value: formatCurrency(totMonth), cls: "bg-blue-50 border-blue-200 text-blue-900" },
        { label: "ยอดสะสมปีนี้", value: formatCurrency(totYtd), cls: "bg-emerald-50 border-emerald-200 text-emerald-900" },
        { label: "อันดับ 1", value: top[0]?.customer_name || top[0]?.serial_no || "-", cls: "bg-amber-50 border-amber-200 text-amber-900" },
      ],
      bars: [],
      rankBars: top.map((r, i) => {
        const val = Number(chartMode === "primary" ? r.cur_month_amt || 0 : r.cur_ytd_amt || 0)
        const base = chartMode === "primary" ? totMonth : totYtd
        return {
          rank: r.cur_rank || r.rank || i + 1,
          code: isF9 ? r.customer_code : r.serial_no,
          name: isF9 ? r.customer_name : r.article_name,
          v1: val,
          v2: Number(chartMode === "primary" ? r.cur_ytd_amt || 0 : r.cur_month_amt || 0),
          pct: base > 0 ? (val * 100) / base : 0,
        }
      }),
      maxVal,
    }
  }, [activeTab, items, summaryMeta, chartMode])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 p-4 gap-3 [&>button]:hidden">
        <DialogHeader className="border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-bold flex flex-wrap items-center gap-2">
                  <span>{chartData.title}</span>
                  <Badge variant="outline" className="font-mono text-[11px] bg-indigo-50 text-indigo-700 border-indigo-200">
                    {activeTab} — {tabLabel}
                  </Badge>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenChange(false)}
                    className="h-6 px-2.5 text-xs font-semibold border-rose-300 text-rose-600 hover:bg-rose-50"
                  >
                    ปิด
                  </Button>
                </DialogTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  บริษัท {filterCompany} · สาขา {filterBranch} · งวดเดือน/ปี {criteriaMonthYear}
                  {criteriaCustomerCode ? ` · ลูกค้า ${criteriaCustomerCode} ${criteriaCustomerName}` : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setChartMode("primary")}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer",
                  chartMode === "primary" ? "bg-white text-blue-700 shadow-xs" : "text-slate-600"
                )}
              >
                มุมมองหลัก
              </button>
              <button
                type="button"
                onClick={() => setChartMode("secondary")}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer",
                  chartMode === "secondary" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-600"
                )}
              >
                มุมมองเปรียบเทียบ
              </button>
            </div>
          </div>
        </DialogHeader>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {chartData.kpis.map((k, idx) => (
            <div key={idx} className={cn("rounded-xl border px-3 py-2 flex flex-col justify-between shadow-2xs", k.cls)}>
              <span className="text-[11px] font-medium opacity-80">{k.label}</span>
              <span className="text-sm font-bold font-mono mt-0.5 truncate" title={k.value}>{k.value}</span>
            </div>
          ))}
        </div>

        <div className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
          {chartData.mode === "MONTHLY" ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200">เปรียบเทียบยอดขายรายเดือน (มกราคม – ธันวาคม)</span>
                <div className="flex items-center gap-4 text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold text-blue-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                    {chartData.legend1}
                  </span>
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                    {chartData.legend2}
                  </span>
                </div>
              </div>
              <div className="h-56 pt-4 pb-1 px-2 border-b border-slate-200 grid grid-cols-12 gap-1.5 items-end">
                {chartData.bars.map((m) => {
                  const h1 = Math.max(m.val1 > 0 ? 6 : 2, Math.round((Math.abs(m.val1) / chartData.maxVal) * 165))
                  const h2 = Math.max(m.val2 !== 0 ? 6 : 2, Math.round((Math.abs(m.val2) / chartData.maxVal) * 165))
                  return (
                    <div key={m.label} className="flex flex-col items-center justify-end h-full group relative">
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 z-20 bg-slate-900 text-white text-[10px] rounded px-2 py-1 whitespace-nowrap shadow-lg">
                        <div className="font-bold">{m.fullLabel}</div>
                        <div className="text-blue-300">{chartData.legend1}: {formatCurrency(m.val1)}</div>
                        <div className="text-emerald-300">{chartData.legend2}: {formatCurrency(m.val2)}</div>
                      </div>
                      <div className="flex items-end justify-center gap-1 w-full">
                        <div style={{ height: `${h1}px` }} className="w-3 sm:w-3.5 rounded-t bg-gradient-to-t from-blue-700 to-blue-500" />
                        <div style={{ height: `${h2}px` }} className={cn("w-3 sm:w-3.5 rounded-t", chartMode === "primary" ? "bg-emerald-500" : "bg-rose-500")} />
                      </div>
                      <span className="text-[10px] font-medium text-slate-600 mt-1 truncate max-w-full">{m.label}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200">สรุปผล 10 อันดับแรก</span>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold text-blue-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                    {chartData.legend1}
                  </span>
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                    {chartData.legend2}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {chartData.rankBars.map((row, idx) => {
                  const w1 = Math.max(4, Math.min(100, Math.round((Math.abs(row.v1) / chartData.maxVal) * 100)))
                  const w2 = row.v2 !== 0 ? Math.max(3, Math.min(100, Math.round((Math.abs(row.v2) / chartData.maxVal) * 100))) : 0
                  return (
                    <div key={`${row.code}-${idx}`} className="bg-white dark:bg-slate-900 border border-slate-200 rounded-lg px-2.5 py-1.5 space-y-1">
                      <div className="flex items-center justify-between gap-1.5 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center bg-blue-100 text-blue-800 shrink-0">
                            {row.rank}
                          </span>
                          <span className="font-mono font-bold text-blue-700 shrink-0">{row.code}</span>
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">{row.name}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 font-mono">
                          <span className="font-bold">{formatCurrency(row.v1)}</span>
                          <Badge variant="outline" className="text-[10px] px-1 py-0 bg-blue-50 text-blue-700 border-blue-200">
                            {row.pct.toFixed(1)}%
                          </Badge>
                        </div>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div style={{ width: `${w1}%` }} className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-500" />
                      </div>
                      {w2 > 0 && (
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div style={{ width: `${w2}%` }} className={cn("h-full rounded-full", row.v2 < 0 ? "bg-rose-500" : "bg-emerald-500")} />
                          </div>
                          <span className="text-[9px] font-mono text-slate-600 shrink-0">{formatCurrency(row.v2)}</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
