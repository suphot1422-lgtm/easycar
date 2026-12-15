"use client"

import { AlertTriangle, Boxes, Flame, Search, TrendingDown, ChevronLeft, ChevronRight, Sparkles } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { DeadStockResponse, fmtThb } from "./types"

interface DeadStockTabProps {
  data: DeadStockResponse | null
  loading: boolean
  warehouse: string
  setWarehouse: (v: string) => void
  riskTier: string
  setRiskTier: (v: string) => void
  search: string
  setSearch: (v: string) => void
  carryingRate: number
  setCarryingRate: (v: number) => void
  sortBy: string
  setSortBy: (v: string) => void
  page: number
  setPage: (p: number) => void
}

const TIER_STYLES: Record<string, { badge: string; bar: string; label: string }> = {
  CRITICAL: { badge: "bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300", bar: "bg-rose-600", label: "วิกฤต (> 365 วัน)" },
  HIGH: { badge: "bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-950/60 dark:text-orange-300", bar: "bg-orange-500", label: "เสี่ยงสูง (181–365 วัน)" },
  WATCH: { badge: "bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300", bar: "bg-amber-400", label: "เฝ้าระวัง (91–180 วัน)" },
  ANOMALY: { badge: "bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-950/60 dark:text-purple-300", bar: "bg-purple-500", label: "ไม่ระบุวันที่" },
  HEALTHY: { badge: "bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300", bar: "bg-emerald-500", label: "ปกติ (≤ 90 วัน)" },
}

export function DeadStockTab({
  data,
  loading,
  warehouse,
  setWarehouse,
  riskTier,
  setRiskTier,
  search,
  setSearch,
  carryingRate,
  setCarryingRate,
  sortBy,
  setSortBy,
  page,
  setPage,
}: DeadStockTabProps) {
  if (!data && loading) {
    return (
      <div className="p-8 text-center text-xs text-muted-foreground">
        กำลังวิเคราะห์ข้อมูลสินค้าและสต็อกคงเหลือจริงจากฐานข้อมูล...
      </div>
    )
  }
  if (!data) return null

  const s = data.summary
  const maxWhsVal = Math.max(...data.by_warehouse.map((w) => w.total_value), 1)

  return (
    <div className="space-y-3">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5 border-border/70">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>มูลค่าสต็อกคงคลังทั้งหมด</span>
            <Boxes className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-bold text-foreground mt-1">{fmtThb(s.total_stock_value)} บาท</div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            {fmtThb(s.total_sku)} รายการ • {fmtThb(s.total_qty)} หน่วย (ณ {data.as_of_date})
          </div>
        </Card>

        <Card className="p-3.5 border-rose-300/70 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20">
          <div className="flex items-center justify-between text-xs text-rose-700 dark:text-rose-300 font-semibold">
            <span>Dead Stock ค้าง &gt; 180 วัน</span>
            <Flame className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-bold text-rose-700 dark:text-rose-300 mt-1">{fmtThb(s.dead_stock_value)} บาท</div>
          <div className="text-[11px] text-rose-600/90 dark:text-rose-400 mt-0.5">
            คิดเป็น {s.dead_stock_pct}% ของสต็อกทั้งหมด ({fmtThb(s.dead_stock_count)} รายการ)
          </div>
        </Card>

        <Card className="p-3.5 border-amber-300/70 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20">
          <div className="flex items-center justify-between text-xs text-amber-800 dark:text-amber-300 font-semibold">
            <span>ต้นทุนเงินทุนจม (ต่อวัน / ต่อเดือน)</span>
            <TrendingDown className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-amber-800 dark:text-amber-300 mt-1">
            {fmtThb(s.carrying_cost_day)} บาท/วัน
          </div>
          <div className="text-[11px] text-amber-700/90 dark:text-amber-400 mt-0.5">
            {fmtThb(s.carrying_cost_month)} บาท/เดือน ({data.carrying_rate_pct}%/ปี)
          </div>
        </Card>

        <Card className="p-3.5 border-purple-300/70 dark:border-purple-900 bg-purple-50/30 dark:bg-purple-950/20">
          <div className="flex items-center justify-between text-xs text-purple-800 dark:text-purple-300 font-semibold">
            <span>ปลดล็อกเงินสดได้ (ระบาย 30%)</span>
            <AlertTriangle className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-purple-800 dark:text-purple-300 mt-1">
            {fmtThb(s.potential_cash_release_30pct)} บาท
          </div>
          <div className="text-[11px] text-purple-700/90 dark:text-purple-400 mt-0.5">
            ข้อมูลไม่ระบุวันที่รับเข้า: {s.anomaly_count} รายการ ({fmtThb(s.anomaly_value)} บ.)
          </div>
        </Card>
      </div>

      {/* Analytics Row: Tier Breakdown + Top Warehouse Dead Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Card className="p-3.5 border-border/70">
          <h3 className="text-xs font-bold text-foreground mb-2.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-rose-600" />
            สัดส่วนความเสี่ยง Dead Stock แยกตามช่วงอายุ
          </h3>
          <div className="space-y-2">
            {data.by_tier.map((t) => {
              const st = TIER_STYLES[t.tier] || TIER_STYLES.HEALTHY
              return (
                <div key={t.tier} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-foreground">{t.label} ({t.count} รายการ)</span>
                    <span className="font-semibold text-foreground">{fmtThb(t.value)} บ. ({t.pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className={`h-full rounded-full ${st.bar}`} style={{ width: `${Math.min(100, Math.max(t.pct, t.value > 0 ? 2 : 0))}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        <Card className="p-3.5 border-border/70">
          <h3 className="text-xs font-bold text-foreground mb-2.5">
            มูลค่าสต็อกและ Dead Stock แยกตามคลังสินค้า (Top คลัง)
          </h3>
          <div className="space-y-2">
            {data.by_warehouse.slice(0, 6).map((w) => {
              const totalW = (w.total_value / maxWhsVal) * 100
              const deadW = w.total_value > 0 ? (w.dead_value / w.total_value) * totalW : 0
              return (
                <div key={w.warehouse} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-foreground truncate max-w-[55%]">
                      {w.warehouse} — {w.warehouse_name} ({w.sku_count})
                    </span>
                    <span className="text-muted-foreground">
                      จม <strong className="text-rose-600">{fmtThb(w.dead_value)}</strong> / {fmtThb(w.total_value)} บ.
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden relative">
                    <div className="h-full bg-slate-300 dark:bg-slate-600 rounded-full" style={{ width: `${Math.max(2, totalW)}%` }} />
                    <div className="h-full bg-rose-600 rounded-full absolute top-0 left-0" style={{ width: `${Math.max(w.dead_value > 0 ? 2 : 0, deadW)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <Card className="p-3 border-border/70">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหารหัสสินค้า, ชื่อรุ่น/อะไหล่, เลขตัวถัง..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <select
            value={warehouse}
            onChange={(e) => {
              setWarehouse(e.target.value)
              setPage(1)
            }}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="ALL">ทุกคลังสินค้า</option>
            {data.warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>

          <select
            value={riskTier}
            onChange={(e) => {
              setRiskTier(e.target.value)
              setPage(1)
            }}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="ALL">ทุกระดับความเสี่ยง</option>
            <option value="CRITICAL">วิกฤต (&gt; 365 วัน)</option>
            <option value="HIGH">เสี่ยงสูง (181–365 วัน)</option>
            <option value="WATCH">เฝ้าระวัง (91–180 วัน)</option>
            <option value="ANOMALY">ข้อมูลผิดปกติ/ไม่ระบุวันที่</option>
            <option value="HEALTHY">หมุนเวียนปกติ (≤ 90 วัน)</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value)
              setPage(1)
            }}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="risk_desc">เรียงตามคะแนนความเสี่ยง AI</option>
            <option value="cost_desc">เรียงตามมูลค่าเงินจมสูงสุด</option>
            <option value="age_desc">เรียงตามอายุสต็อกนานสุด</option>
          </select>

          <div className="flex items-center gap-1.5 text-xs text-muted-foreground border rounded-md px-2.5 h-8 bg-muted/30">
            <span>ต้นทุนเงินทุน:</span>
            <input
              type="number"
              min={1}
              max={30}
              step={1}
              value={carryingRate}
              onChange={(e) => setCarryingRate(Number(e.target.value) || 12)}
              className="w-11 bg-transparent font-bold text-foreground text-center focus:outline-none"
            />
            <span>%/ปี</span>
          </div>
        </div>

        {/* 10-Row SKU Table */}
        <div className="mt-3 overflow-x-auto border rounded-md">
          <table className="w-full text-xs">
            <thead className="bg-muted/60 text-muted-foreground border-b">
              <tr>
                <th className="py-2 px-2.5 text-left font-semibold">รหัส / ชื่อสินค้า</th>
                <th className="py-2 px-2.5 text-left font-semibold">คลัง</th>
                <th className="py-2 px-2.5 text-right font-semibold">คงเหลือ</th>
                <th className="py-2 px-2.5 text-right font-semibold">มูลค่าทุน (บาท)</th>
                <th className="py-2 px-2.5 text-center font-semibold">วันที่รับ / อายุ</th>
                <th className="py-2 px-2.5 text-center font-semibold">คะแนน AI</th>
                <th className="py-2 px-2.5 text-right font-semibold">ต้นทุนจม/เดือน</th>
                <th className="py-2 px-2.5 text-left font-semibold">คำแนะนำ AI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    ไม่พบรายการสินค้าที่ตรงกับเงื่อนไข
                  </td>
                </tr>
              ) : (
                data.items.map((it, idx) => {
                  const st = TIER_STYLES[it.risk_tier] || TIER_STYLES.HEALTHY
                  return (
                    <tr key={`${it.item_code}-${it.warehouse}-${it.frame_no}-${idx}`} className="hover:bg-muted/30">
                      <td className="py-2 px-2.5">
                        <div className="font-semibold text-foreground">{it.item_code} — {it.item_name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {it.frame_no ? `เลขตัวถัง: ${it.frame_no}` : it.color_name ? `สี: ${it.color_name}` : "อะไหล่/วัสดุทั่วไป"}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <span className="font-medium">{it.warehouse}</span>
                        <span className="text-[11px] text-muted-foreground block">{it.warehouse_name}</span>
                      </td>
                      <td className="py-2 px-2.5 text-right whitespace-nowrap">
                        {fmtThb(it.qty)} {it.unit}
                      </td>
                      <td className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">
                        {fmtThb(it.cost_value, 2)}
                      </td>
                      <td className="py-2 px-2.5 text-center whitespace-nowrap">
                        <div>{it.receive_date}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {it.age_days !== null ? `${fmtThb(it.age_days)} วัน` : "ไม่ระบุวันที่"}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 text-center whitespace-nowrap">
                        <Badge variant="outline" className={`text-[10px] font-bold ${st.badge}`}>
                          {it.risk_score}/100 • {st.label.split(" ")[0]}
                        </Badge>
                      </td>
                      <td className="py-2 px-2.5 text-right text-amber-700 dark:text-amber-300 font-medium whitespace-nowrap">
                        {fmtThb(it.carrying_cost_month)} บ.
                      </td>
                      <td className="py-2 px-2.5 text-[11px] text-foreground max-w-[240px]">
                        {it.ai_action}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="mt-2.5 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            แสดงหน้า {data.pagination.page} จาก {data.pagination.total_pages} (ทั้งหมด {fmtThb(data.pagination.total_items)} รายการ)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(Math.max(1, page - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border bg-background disabled:opacity-40 hover:bg-muted"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> ก่อนหน้า
            </button>
            <button
              type="button"
              disabled={page >= data.pagination.total_pages}
              onClick={() => setPage(page + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border bg-background disabled:opacity-40 hover:bg-muted"
            >
              ถัดไป <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </Card>
    </div>
  )
}
