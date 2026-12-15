"use client"

import { useState } from "react"
import { ArrowRight, Briefcase, Cpu, Database, Factory, Layers, Sparkles } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { NiaBlueprintResponse, fmtThb } from "./types"

interface NiaRoadmapTabProps {
  data: NiaBlueprintResponse | null
  loading: boolean
  budgetMode: "lean" | "full"
  setBudgetMode: (m: "lean" | "full") => void
}

const LAYER_STYLES: Record<string, { badge: string; iconBg: string }> = {
  front: { badge: "border-indigo-300 text-indigo-700 dark:text-indigo-300", iconBg: "bg-indigo-500/10 text-indigo-600" },
  back: { badge: "border-emerald-300 text-emerald-700 dark:text-emerald-300", iconBg: "bg-emerald-500/10 text-emerald-600" },
  production: { badge: "border-rose-300 text-rose-700 dark:text-rose-300", iconBg: "bg-rose-500/10 text-rose-600" },
}

export function NiaRoadmapTab({ data, loading, budgetMode, setBudgetMode }: NiaRoadmapTabProps) {
  const [salaryRatioPct, setSalaryRatioPct] = useState(70)

  if (!data && loading) {
    return (
      <div className="p-8 text-center text-xs text-muted-foreground">
        กำลังโหลดพิมพ์เขียวแผนแพลตฟอร์ม AI 3 ชั้นและงบประมาณขอทุน NIA...
      </div>
    )
  }
  if (!data) return null

  const ll = data.living_lab_baseline
  const totalBudget = data.budget_summary.total_budget
  const nia75Total = data.budget_summary.nia_75_total
  const comp25Total = data.budget_summary.company_25_total
  const coveredPayroll = comp25Total * (salaryRatioPct / 100)
  const netNewCash = comp25Total - coveredPayroll
  const netNewPct = totalBudget > 0 ? (netNewCash / totalBudget) * 100 : 0

  return (
    <div className={`space-y-3 transition-opacity ${loading ? "opacity-70" : "opacity-100"}`}>
      {/* Living Lab Real-Data Proof Banner */}
      <Card className="p-3 border-emerald-300/70 dark:border-emerald-900 bg-gradient-to-r from-emerald-50/60 via-background to-indigo-50/40 dark:from-emerald-950/20 dark:to-indigo-950/10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-emerald-600 text-white text-[10px]">ฐานทดสอบจริง (TRL 5–6 → 8)</Badge>
            <h3 className="text-xs font-bold text-foreground">
              ข้อมูลจริงในองค์กรสำหรับพิสูจน์ผลลัพธ์และขอทุน {data.nia_track}
            </h3>
          </div>
          <span className="text-[11px] text-muted-foreground">
            ระบบขายอัตโนมัติและ ERP หลักพัฒนาเสร็จแล้ว — ขอทุนเฉพาะเชื่อม AI 3 ชั้น + Dataset + SaaS
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded border bg-card p-2">
            <div className="text-[11px] text-muted-foreground">สต็อกรถยนต์พร้อมขาย</div>
            <div className="font-bold text-foreground">{fmtThb(ll.vehicle_stock_value)} บ.</div>
          </div>
          <div className="rounded border bg-card p-2">
            <div className="text-[11px] text-muted-foreground">อะไหล่/วัสดุ &amp; สต็อกรวม</div>
            <div className="font-bold text-indigo-600">{fmtThb(ll.parts_stock_value)} / {fmtThb(ll.total_stock_value)} บ.</div>
          </div>
          <div className="rounded border bg-card p-2">
            <div className="text-[11px] text-muted-foreground">ลูกหนี้คงค้างจริง</div>
            <div className="font-bold text-emerald-600">{fmtThb(ll.ar_open_total)} บ.</div>
          </div>
          <div className="rounded border bg-card p-2">
            <div className="text-[11px] text-muted-foreground">เจ้าหนี้รอจ่ายจริง</div>
            <div className="font-bold text-amber-600">{fmtThb(ll.ap_open_total)} บ.</div>
          </div>
        </div>
      </Card>

      {/* 3-Layer Closed-Loop Architecture Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {data.layers.map((layer) => {
          const st = LAYER_STYLES[layer.id] || LAYER_STYLES.back
          return (
            <Card key={layer.id} className="p-3 border-border/70 flex flex-col justify-between gap-2.5">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={`p-2 rounded-lg shrink-0 ${st.iconBg}`}>
                      {layer.id === "front" ? <Sparkles className="w-4 h-4" /> : layer.id === "back" ? <Database className="w-4 h-4" /> : <Factory className="w-4 h-4" />}
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-muted-foreground">{layer.layer_no}</span>
                      <h4 className="text-xs font-bold text-foreground leading-snug">{layer.title}</h4>
                    </div>
                  </div>
                </div>
                <Badge variant="outline" className={`text-[10px] ${st.badge}`}>{layer.status}</Badge>
                <p className="text-[11px] font-medium text-foreground">{layer.role_summary}</p>
                <ul className="space-y-1 text-[11px] text-muted-foreground list-disc list-inside">
                  {layer.capabilities.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-2 border-t text-[11px] text-indigo-700 dark:text-indigo-300 flex items-start gap-1">
                <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{layer.connects_to}</span>
              </div>
            </Card>
          )
        })}
      </div>

      {/* Strict 2-Category NIA Budget Breakdown with Lean / Full Switcher */}
      <Card className="p-3 border-border/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-indigo-600" />
            โครงสร้างงบประมาณขอทุน NIA 75/25 (เฉพาะ 2 หมวดค่าใช้จ่ายหลัก)
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBudgetMode("lean")}
              className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                budgetMode === "lean" ? "bg-indigo-600 text-white border-indigo-600" : "bg-background hover:bg-muted"
              }`}
            >
              แผนคล่องตัว (4.0 ล้านบาท — NIA 3.0 ลบ.)
            </button>
            <button
              type="button"
              onClick={() => setBudgetMode("full")}
              className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                budgetMode === "full" ? "bg-indigo-600 text-white border-indigo-600" : "bg-background hover:bg-muted"
              }`}
            >
              แผนเต็มรูปแบบ (6.0 ล้านบาท — NIA 4.5 ลบ.)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border rounded-md">
          <table className="w-full text-xs">
            <thead className="bg-muted/60 text-muted-foreground border-b">
              <tr>
                <th className="py-2 px-2.5 text-left font-semibold">ขอบเขตชั้นระบบ</th>
                <th className="py-2 px-2.5 text-left font-semibold">หมวดค่าใช้จ่าย (เฉพาะ 2 หมวดหลัก)</th>
                <th className="py-2 px-2.5 text-right font-semibold">งบรวม (บาท)</th>
                <th className="py-2 px-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-300">NIA 75% (บาท)</th>
                <th className="py-2 px-2.5 text-right font-semibold text-amber-700 dark:text-amber-300">บริษัท 25% (บาท)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.budget_rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-muted/30">
                  <td className="py-2 px-2.5 font-semibold max-w-[200px]">{row.part}</td>
                  <td className="py-2 px-2.5">
                    <div className="font-medium text-foreground">{row.category}</div>
                    <div className="text-[11px] text-muted-foreground">{row.scope_note}</div>
                  </td>
                  <td className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">{fmtThb(row.total_thb)}</td>
                  <td className="py-2 px-2.5 text-right font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                    {fmtThb(row.nia_75_thb)}
                  </td>
                  <td className="py-2 px-2.5 text-right font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                    {fmtThb(row.company_25_thb)}
                  </td>
                </tr>
              ))}
              <tr className="bg-muted/50 font-bold">
                <td colSpan={2} className="py-2 px-2.5 text-right">รวมงบประมาณทั้งโครงการ</td>
                <td className="py-2 px-2.5 text-right">{fmtThb(totalBudget)}</td>
                <td className="py-2 px-2.5 text-right text-emerald-700 dark:text-emerald-300">{fmtThb(nia75Total)}</td>
                <td className="py-2 px-2.5 text-right text-amber-700 dark:text-amber-300">{fmtThb(comp25Total)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 25% Company Co-Pay Cash Optimizer */}
        <div className="rounded-lg border bg-amber-50/40 dark:bg-amber-950/20 p-3 grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-semibold">จัดสรรค่าแรงพนักงานประจำเดิมลงฝั่ง 25%</span>
              <strong className="text-amber-700 dark:text-amber-300">{salaryRatioPct}%</strong>
            </div>
            <input type="range" min={0} max={90} step={5} value={salaryRatioPct} onChange={(e) => setSalaryRatioPct(Number(e.target.value))} className="w-full accent-amber-600" />
            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Briefcase className="w-3 h-3" /> ใช้บันทึกเวลาทำงาน + สลิปเงินเดือนที่มีอยู่จริงทุกเดือน
            </div>
          </div>

          <div className="text-xs space-y-0.5">
            <div className="text-muted-foreground">ส่วนสมทบ 25% ทั้งหมด: <strong className="text-foreground">{fmtThb(comp25Total)} บ.</strong></div>
            <div className="text-emerald-700 dark:text-emerald-300">
              ครอบคลุมด้วยเงินเดือนเดิมแล้ว: <strong>{fmtThb(coveredPayroll)} บ.</strong>
            </div>
            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Cpu className="w-3 h-3" /> ใช้ AI ช่วยพัฒนาและจัดเตรียมชุดข้อมูลลดเวลาวิจัย 2–3 เท่า
            </div>
          </div>

          <div className="rounded border bg-card p-2 text-center">
            <div className="text-[11px] text-muted-foreground">เงินสดก้อนใหม่สุทธิที่ต้องควักเพิ่ม</div>
            <div className="text-base font-extrabold text-amber-700 dark:text-amber-300">
              {fmtThb(netNewCash)} บาท ({netNewPct.toFixed(1)}% ของโครงการ)
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}
