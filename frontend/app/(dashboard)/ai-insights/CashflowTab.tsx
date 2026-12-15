"use client"

import { useState } from "react"
import { ArrowDownLeft, ArrowUpRight, Banknote, ShieldAlert, Sliders, Sparkles } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { CashflowResponse, fmtThb } from "./types"

interface CashflowTabProps {
  data: CashflowResponse | null
  loading: boolean
}

const SEV_STYLE: Record<string, string> = {
  critical: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300",
  warning: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300",
  info: "bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300",
}

export function CashflowTab({ data, loading }: CashflowTabProps) {
  const [dsClearPct, setDsClearPct] = useState(30)
  const [discountPct, setDiscountPct] = useState(15)
  const [arAccelPct, setArAccelPct] = useState(40)

  if (!data && loading) {
    return (
      <div className="p-8 text-center text-xs text-muted-foreground">
        กำลังวิเคราะห์ข้อมูลลูกหนี้ เจ้าหนี้ และกระแสเงินสดจากฐานข้อมูล...
      </div>
    )
  }
  if (!data) return null

  const simCashDs = data.dead_stock_link.dead_stock_value * (dsClearPct / 100) * (1 - discountPct / 100)
  const simCashAr = data.what_if.ar_base_amount * (arAccelPct / 100)
  const simTotalCash = simCashDs + simCashAr
  const simDailyBoost = simTotalCash / 90
  const simSavedMonth = data.dead_stock_link.carrying_cost_month * (dsClearPct / 100)

  const maxPeriodBar = Math.max(
    ...data.forecast.flatMap((p) => [p.inflow_ar, p.outflow_ap]),
    1
  )

  return (
    <div className="space-y-3">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5 border-emerald-300/70 dark:border-emerald-900 bg-emerald-50/30 dark:bg-emerald-950/20">
          <div className="flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
            <span>ลูกหนี้คงค้างรอรับทั้งหมด</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">
            {fmtThb(data.ar.total_open)} บาท
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            {data.ar.doc_count} เอกสาร • เป้าเก็บ {fmtThb(data.summary_90d.daily_ar_target)} บ./วัน
          </div>
        </Card>

        <Card className="p-3.5 border-rose-300/70 dark:border-rose-900 bg-rose-50/30 dark:bg-rose-950/20">
          <div className="flex items-center justify-between text-xs text-rose-800 dark:text-rose-300 font-semibold">
            <span>เจ้าหนี้รอจ่ายทั้งหมด</span>
            <ArrowUpRight className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-bold text-rose-700 dark:text-rose-300 mt-1">
            {fmtThb(data.ap.total_open)} บาท
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            {data.ap.doc_count} เอกสาร • เฉลี่ย {fmtThb(data.summary_90d.daily_ap_avg)} บ./วัน
          </div>
        </Card>

        <Card className="p-3.5 border-border/70">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
            <span>สุทธิคาดการณ์ 90 วัน (ฐานข้อมูล ณ {data.anchor_date})</span>
            <Banknote className="w-4 h-4 text-sky-600" />
          </div>
          <div className={`text-xl font-bold mt-1 ${data.summary_90d.net_90d >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
            {data.summary_90d.net_90d >= 0 ? "+" : ""}{fmtThb(data.summary_90d.net_90d)} บาท
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            เงินสด/ธนาคารในบัญชี: {fmtThb(data.gl_cash.gl_cash_net)} บาท
          </div>
        </Card>

        <Card className="p-3.5 border-indigo-300/70 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20">
          <div className="flex items-center justify-between text-xs text-indigo-800 dark:text-indigo-300 font-semibold">
            <span>เงินสดปลดล็อกได้จากแผนจำลอง</span>
            <Sparkles className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-indigo-700 dark:text-indigo-300 mt-1">
            +{fmtThb(simTotalCash)} บาท
          </div>
          <div className="text-[11px] text-indigo-700/90 dark:text-indigo-400 mt-0.5">
            เพิ่มสภาพคล่อง {fmtThb(simDailyBoost)} บ./วัน (ลดต้นทุนจม {fmtThb(simSavedMonth)} บ./ด.)
          </div>
        </Card>
      </div>

      {/* Interactive What-If Cash Release Simulator */}
      <Card className="p-3.5 border-indigo-200 dark:border-indigo-900 bg-gradient-to-r from-indigo-50/60 via-background to-emerald-50/40 dark:from-indigo-950/20 dark:to-emerald-950/10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-indigo-600" />
            เครื่องจำลองปลดล็อกเงินสด AI (What-If Simulator: ระบาย Dead Stock + เร่งเก็บลูกหนี้)
          </h3>
          <span className="text-[11px] text-muted-foreground">
            เลื่อนตัวปรับเพื่อดูเงินสดหมุนเวียนที่กลับเข้าบัญชีทันที (บาทจริง และ บาท/วัน)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span>ระบาย Dead Stock</span>
              <strong className="text-indigo-600">{dsClearPct}%</strong>
            </div>
            <input
              type="range"
              min={0}
              max={80}
              step={5}
              value={dsClearPct}
              onChange={(e) => setDsClearPct(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
            <div className="text-[11px] text-muted-foreground">จากฐาน {fmtThb(data.dead_stock_link.dead_stock_value)} บ.</div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span>ส่วนลดเคลียร์สต็อก</span>
              <strong className="text-amber-600">{discountPct}%</strong>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={5}
              value={discountPct}
              onChange={(e) => setDiscountPct(Number(e.target.value))}
              className="w-full accent-amber-600"
            />
            <div className="text-[11px] text-muted-foreground">ได้เงินสด {fmtThb(simCashDs)} บ.</div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span>เร่งเก็บลูกหนี้ค้าง</span>
              <strong className="text-emerald-600">{arAccelPct}%</strong>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={arAccelPct}
              onChange={(e) => setArAccelPct(Number(e.target.value))}
              className="w-full accent-emerald-600"
            />
            <div className="text-[11px] text-muted-foreground">ได้เงินสด {fmtThb(simCashAr)} บ.</div>
          </div>

          <div className="rounded-lg border bg-card p-2.5 text-center">
            <div className="text-[11px] text-muted-foreground">เงินสดหมุนเวียนเพิ่มขึ้นใน 90 วัน</div>
            <div className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
              +{fmtThb(simTotalCash)} บ.
            </div>
            <div className="text-[11px] font-semibold text-emerald-600">
              +{fmtThb(simDailyBoost)} บาท/วัน
            </div>
          </div>
        </div>
      </Card>

      {/* 6-Period Forecast + Anomaly Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Card className="p-3.5 border-border/70">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-xs font-bold text-foreground">พยากรณ์เงินเข้า (ลูกหนี้) vs เงินออก (เจ้าหนี้) ราย 15 วัน</h3>
            <span className="text-[11px] text-muted-foreground">ระยะ 90 วัน</span>
          </div>
          <div className="space-y-2.5">
            {data.forecast.map((p) => {
              const inW = (p.inflow_ar / maxPeriodBar) * 100
              const outW = (p.outflow_ap / maxPeriodBar) * 100
              return (
                <div key={p.bucket} className="space-y-1 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">{p.label}</span>
                    <span>
                      รับ <strong className="text-emerald-600">{fmtThb(p.inflow_ar)}</strong> | จ่าย{" "}
                      <strong className="text-rose-600">{fmtThb(p.outflow_ap)}</strong> | สุทธิ{" "}
                      <strong className={p.net_flow >= 0 ? "text-emerald-600" : "text-rose-600"}>
                        {p.net_flow >= 0 ? "+" : ""}{fmtThb(p.net_flow)}
                      </strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.max(p.inflow_ar > 0 ? 3 : 0, inW)}%` }} />
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-rose-500 rounded-full" style={{ width: `${Math.max(p.outflow_ap > 0 ? 3 : 0, outW)}%` }} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        <Card className="p-3.5 border-border/70">
          <h3 className="text-xs font-bold text-foreground mb-2.5 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
            AI ตรวจจับความเสี่ยงและรายการผิดปกติอัตโนมัติ (Anomaly Radar)
          </h3>
          <div className="space-y-2 max-h-[270px] overflow-y-auto pr-1">
            {data.anomalies.map((a, idx) => (
              <div key={idx} className="rounded-md border p-2.5 bg-muted/20 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className={`text-[10px] ${SEV_STYLE[a.severity] || SEV_STYLE.info}`}>
                      {a.category}
                    </Badge>
                    <span className="text-xs font-semibold text-foreground">{a.title}</span>
                  </div>
                  <span className="text-xs font-bold text-rose-600 whitespace-nowrap">{fmtThb(a.amount_thb)} บ.</span>
                </div>
                <p className="text-[11px] text-muted-foreground">{a.detail}</p>
                <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">แนวทางแนะนำ: {a.action}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Top 10 AR & AP Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Card className="p-3.5 border-border/70">
          <h3 className="text-xs font-bold text-foreground mb-2">ลูกหนี้ค้างรับสูงสุด (10 อันดับแรก)</h3>
          <div className="overflow-x-auto border rounded-md">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 text-muted-foreground border-b">
                <tr>
                  <th className="py-1.5 px-2 text-left">ลูกหนี้</th>
                  <th className="py-1.5 px-2 text-right">เอกสาร</th>
                  <th className="py-1.5 px-2 text-right">ยอดคงค้าง (บ.)</th>
                  <th className="py-1.5 px-2 text-right">สัดส่วน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.ar.top_debtors.map((d) => (
                  <tr key={d.customer_code} className="hover:bg-muted/30">
                    <td className="py-1.5 px-2">
                      <div className="font-medium truncate max-w-[200px]">{d.customer_name}</div>
                      <div className="text-[10px] text-muted-foreground">{d.customer_code} • ครบกำหนด {d.nearest_due_date}</div>
                    </td>
                    <td className="py-1.5 px-2 text-right">{d.doc_count}</td>
                    <td className="py-1.5 px-2 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                      {fmtThb(d.balance, 2)}
                    </td>
                    <td className="py-1.5 px-2 text-right">{d.share_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-3.5 border-border/70">
          <h3 className="text-xs font-bold text-foreground mb-2">เจ้าหนี้รอจ่ายสูงสุด (10 อันดับแรก)</h3>
          <div className="overflow-x-auto border rounded-md">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 text-muted-foreground border-b">
                <tr>
                  <th className="py-1.5 px-2 text-left">ผู้จำหน่าย / เจ้าหนี้</th>
                  <th className="py-1.5 px-2 text-right">เอกสาร</th>
                  <th className="py-1.5 px-2 text-right">ยอดรอจ่าย (บ.)</th>
                  <th className="py-1.5 px-2 text-right">สัดส่วน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.ap.top_vendors.map((v) => (
                  <tr key={v.vendor_code} className="hover:bg-muted/30">
                    <td className="py-1.5 px-2">
                      <div className="font-medium truncate max-w-[200px]">{v.vendor_name}</div>
                      <div className="text-[10px] text-muted-foreground">{v.vendor_code} • ครบกำหนด {v.nearest_due_date}</div>
                    </td>
                    <td className="py-1.5 px-2 text-right">{v.doc_count}</td>
                    <td className="py-1.5 px-2 text-right font-semibold text-rose-700 dark:text-rose-300">
                      {fmtThb(v.amount, 2)}
                    </td>
                    <td className="py-1.5 px-2 text-right">{v.share_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  )
}
