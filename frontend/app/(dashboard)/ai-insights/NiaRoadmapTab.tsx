"use client"

import { useState } from "react"
import { Briefcase, Cpu, Factory, Layers, Sparkles } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { NiaBlueprintResponse, fmtThb } from "./types"

interface NiaRoadmapTabProps {
  data: NiaBlueprintResponse | null
  loading: boolean
}

export function NiaRoadmapTab({ data, loading }: NiaRoadmapTabProps) {
  const [salaryRatioPct, setSalaryRatioPct] = useState(70)

  if (!data && loading) {
    return (
      <div className="p-8 text-center text-xs text-muted-foreground">
        กำลังโหลดพิมพ์เขียวแผนพัฒนา AI 2 ส่วนและโครงสร้างงบประมาณขอทุน NIA...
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
    <div className="space-y-3">
      {/* Living Lab Real-Data Proof Banner */}
      <Card className="p-3.5 border-emerald-300/70 dark:border-emerald-900 bg-gradient-to-r from-emerald-50/60 via-background to-sky-50/40 dark:from-emerald-950/20 dark:to-sky-950/10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-emerald-600 text-white text-[10px]">Living Lab พร้อมทดสอบจริง (TRL 5–6)</Badge>
            <h3 className="text-xs font-bold text-foreground">
              ข้อมูลจริงจากฐานข้อมูลบริษัทที่ใช้เป็นสนามทดสอบและสร้าง Dataset
            </h3>
          </div>
          <span className="text-[11px] text-muted-foreground">
            ระบบ ERP เดิมสร้างเสร็จด้วยทุนบริษัท 100% — งบขอทุน NIA ลงที่ Deep AI + SaaS ล้วนๆ
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded border bg-card p-2">
            <div className="text-[11px] text-muted-foreground">มูลค่าสต็อกจริงในระบบ</div>
            <div className="font-bold text-foreground">{fmtThb(ll.total_stock_value)} บ. ({ll.total_sku} รายการ)</div>
          </div>
          <div className="rounded border bg-card p-2">
            <div className="text-[11px] text-muted-foreground">Dead Stock ที่ AI ตรวจพบ</div>
            <div className="font-bold text-rose-600">{fmtThb(ll.dead_stock_value)} บ. ({ll.dead_stock_pct}%)</div>
          </div>
          <div className="rounded border bg-card p-2">
            <div className="text-[11px] text-muted-foreground">ยอดลูกหนี้คงค้างจริง</div>
            <div className="font-bold text-emerald-600">{fmtThb(ll.ar_open_total)} บ.</div>
          </div>
          <div className="rounded border bg-card p-2">
            <div className="text-[11px] text-muted-foreground">ยอดเจ้าหนี้รอจ่ายจริง</div>
            <div className="font-bold text-amber-600">{fmtThb(ll.ap_open_total)} บ.</div>
          </div>
        </div>
      </Card>

      {/* 2-Part Split Cards: Office vs Production */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {data.parts.map((part) => {
          const isOffice = part.id === "office"
          return (
            <Card key={part.id} className="p-3.5 border-border/70 flex flex-col justify-between gap-2.5">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={`p-2 rounded-lg ${isOffice ? "bg-indigo-500/10 text-indigo-600" : "bg-rose-500/10 text-rose-600"}`}>
                      {isOffice ? <Briefcase className="w-4 h-4" /> : <Factory className="w-4 h-4" />}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">{part.title}</h4>
                      <span className="text-[11px] text-muted-foreground">{part.target_track}</span>
                    </div>
                  </div>
                  <Badge variant="outline" className={`text-[10px] ${isOffice ? "border-indigo-300 text-indigo-700 dark:text-indigo-300" : "border-rose-300 text-rose-700 dark:text-rose-300"}`}>
                    {part.status}
                  </Badge>
                </div>

                <ul className="space-y-1 text-xs text-foreground list-disc list-inside">
                  {part.deliverables.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>

                <div className="rounded border bg-muted/30 p-2 text-[11px] text-muted-foreground flex items-start gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span><strong className="text-foreground">ใช้ AI ในการพัฒนา:</strong> {part.ai_dev_accelerator}</span>
                </div>
              </div>

              <div className="pt-2 border-t flex items-center justify-between text-xs">
                <span className="text-muted-foreground">งบเฉพาะส่วนนี้: <strong className="text-foreground">{fmtThb(part.budget_total)} บ.</strong></span>
                <div className="flex gap-3">
                  <span className="text-emerald-600 font-semibold">NIA 75%: {fmtThb(part.nia_75)} บ.</span>
                  <span className="text-amber-600 font-semibold">บริษัท 25%: {fmtThb(part.company_25)} บ.</span>
                </div>
              </div>
            </Card>
          )
        })}
      </div>

      {/* Strict 2-Category NIA Budget Breakdown */}
      <Card className="p-3.5 border-border/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-indigo-600" />
            โครงสร้างงบประมาณ 2 ส่วน แยกตาม 2 หมวดค่าใช้จ่ายหลัก (NIA 75% / บริษัทสมทบ 25%)
          </h3>
          <div className="flex items-center gap-2 text-xs">
            <Cpu className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">ใช้ AI เร่งพัฒนาลดต้นทุนและเวลาสร้างระบบ &amp; Dataset</span>
          </div>
        </div>

        <div className="overflow-x-auto border rounded-md">
          <table className="w-full text-xs">
            <thead className="bg-muted/60 text-muted-foreground border-b">
              <tr>
                <th className="py-2 px-2.5 text-left font-semibold">ส่วนงาน</th>
                <th className="py-2 px-2.5 text-left font-semibold">หมวดค่าใช้จ่ายตามเกณฑ์ NIA</th>
                <th className="py-2 px-2.5 text-right font-semibold">งบรวม (บาท)</th>
                <th className="py-2 px-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-300">NIA 75% (บาท)</th>
                <th className="py-2 px-2.5 text-right font-semibold text-amber-700 dark:text-amber-300">บริษัท 25% (บาท)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.budget_rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-muted/30">
                  <td className="py-2 px-2.5 font-semibold whitespace-nowrap">{row.part}</td>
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
                <td colSpan={2} className="py-2 px-2.5 text-right">รวมงบประมาณทั้งโครงการ (2 ส่วน × 2 หมวด)</td>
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
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={salaryRatioPct}
              onChange={(e) => setSalaryRatioPct(Number(e.target.value))}
              className="w-full accent-amber-600"
            />
            <div className="text-[11px] text-muted-foreground">ใช้ Timesheet + สลิปเงินเดือนที่มีอยู่แล้วทุกเดือน</div>
          </div>

          <div className="text-xs space-y-0.5">
            <div className="text-muted-foreground">สมทบ 25% ทั้งหมด: <strong className="text-foreground">{fmtThb(comp25Total)} บ.</strong></div>
            <div className="text-emerald-700 dark:text-emerald-300">
              ครอบคลุมด้วยเงินเดือนพนักงานเดิม: <strong>{fmtThb(coveredPayroll)} บ.</strong>
            </div>
          </div>

          <div className="rounded border bg-card p-2 text-center">
            <div className="text-[11px] text-muted-foreground">เงินสดก้อนใหม่ที่ต้องควักเพิ่มสุทธิ</div>
            <div className="text-base font-extrabold text-amber-700 dark:text-amber-300">
              {fmtThb(netNewCash)} บาท ({netNewPct.toFixed(1)}% ของโครงการ)
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}
