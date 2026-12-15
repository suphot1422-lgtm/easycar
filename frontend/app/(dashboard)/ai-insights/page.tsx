"use client"

import { Suspense, useCallback, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  Boxes,
  Building2,
  Download,
  Layers,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { exportReportToExcel } from "@/lib/report-exporter"
import { DeadStockTab } from "./DeadStockTab"
import { CashflowTab } from "./CashflowTab"
import { NiaRoadmapTab } from "./NiaRoadmapTab"
import {
  AiCompanyOption,
  CashflowResponse,
  DeadStockResponse,
  NiaBlueprintResponse,
  getAiApiBase,
} from "./types"

type TabKey = "dead-stock" | "cashflow" | "nia-plan"

function AiInsightsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawTab = searchParams.get("tab")
  const initialTab: TabKey =
    rawTab === "cashflow" || rawTab === "nia-plan" ? rawTab : "dead-stock"

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab)
  const [companyCode, setCompanyCode] = useState("99")
  const [companies, setCompanies] = useState<AiCompanyOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    { code: "77", name: "บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์ จก." },
    { code: "88", name: "บัญชีผู้บริหาร" },
    { code: "ALL", name: "รวมทุกบริษัท" },
  ])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [dsData, setDsData] = useState<DeadStockResponse | null>(null)
  const [dsLoading, setDsLoading] = useState(false)
  const [stockCategory, setStockCategory] = useState("VEHICLE")
  const [warehouse, setWarehouse] = useState("ALL")
  const [riskTier, setRiskTier] = useState("ALL")
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [carryingRate, setCarryingRate] = useState(12)
  const [sortBy, setSortBy] = useState("risk_desc")
  const [asOfDate, setAsOfDate] = useState("")
  const [page, setPage] = useState(1)

  const [cfData, setCfData] = useState<CashflowResponse | null>(null)
  const [cfLoading, setCfLoading] = useState(false)
  const [niaData, setNiaData] = useState<NiaBlueprintResponse | null>(null)
  const [niaLoading, setNiaLoading] = useState(false)
  const [budgetMode, setBudgetMode] = useState<"lean" | "full">("lean")

  useEffect(() => {
    if (rawTab === "dead-stock" || rawTab === "cashflow" || rawTab === "nia-plan") {
      setActiveTab(rawTab)
    }
  }, [rawTab])

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    fetch(`${getAiApiBase()}/ai-insights/companies`)
      .then((r) => (r.ok ? r.json() : null))
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) setCompanies(list)
      })
      .catch(() => {})
  }, [])

  const loadDeadStock = useCallback(async () => {
    setDsLoading(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams({
        company_code: companyCode,
        stock_category: stockCategory,
        warehouse,
        risk_tier: riskTier,
        carrying_rate_pct: String(carryingRate),
        sort_by: sortBy,
        page: String(page),
        page_size: "10",
      })
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim())
      if (asOfDate.trim()) params.set("as_of_date", asOfDate.trim())
      const res = await fetch(`${getAiApiBase()}/ai-insights/dead-stock?${params}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลวิเคราะห์สต็อกค้างได้")
      setDsData(await res.json())
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setDsLoading(false)
    }
  }, [companyCode, stockCategory, warehouse, riskTier, debouncedSearch, carryingRate, sortBy, asOfDate, page])

  const loadCashflow = useCallback(async () => {
    setCfLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch(
        `${getAiApiBase()}/ai-insights/cashflow?company_code=${encodeURIComponent(companyCode)}`
      )
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลพยากรณ์กระแสเงินสดได้")
      setCfData(await res.json())
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setCfLoading(false)
    }
  }, [companyCode])

  const loadNiaBlueprint = useCallback(async () => {
    setNiaLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch(
        `${getAiApiBase()}/ai-insights/nia-blueprint?company_code=${encodeURIComponent(companyCode)}&budget_mode=${budgetMode}`
      )
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลแผนแพลตฟอร์ม AI 3 ชั้นและงบ NIA ได้")
      setNiaData(await res.json())
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setNiaLoading(false)
    }
  }, [companyCode, budgetMode])

  useEffect(() => {
    if (activeTab === "dead-stock") loadDeadStock()
    else if (activeTab === "cashflow") loadCashflow()
    else loadNiaBlueprint()
  }, [activeTab, loadDeadStock, loadCashflow, loadNiaBlueprint])

  const handleRefresh = useCallback(() => {
    if (activeTab === "dead-stock") loadDeadStock()
    else if (activeTab === "cashflow") loadCashflow()
    else loadNiaBlueprint()
  }, [activeTab, loadDeadStock, loadCashflow, loadNiaBlueprint])

  const handleExit = useCallback(() => {
    router.push("/dashboard")
  }, [router])

  const handleExportExcel = useCallback(() => {
    const companyName = companies.find((c) => c.code === companyCode)?.name || companyCode
    if (activeTab === "dead-stock" && dsData) {
      exportReportToExcel({
        reportCode: "AI-STOCK",
        reportTitle: "รายงานวิเคราะห์สต็อกค้างนานและต้นทุนเงินทุนจม",
        params: { บริษัท: `${companyCode} — ${companyName}`, หมวดสินค้า: stockCategory, ณ_วันที่: dsData.as_of_date },
        headers: ["รหัสสินค้า", "ชื่อรายการ", "หมวดหมู่", "คลัง", "เลขตัวถัง", "คงเหลือ", "หน่วย", "มูลค่าทุน", "วันที่รับเข้า", "อายุ(วัน)", "คะแนนความเสี่ยง", "ต้นทุนจม/เดือน", "คำแนะนำ"],
        rows: dsData.items.map((it) => [
          it.item_code, it.item_name, it.item_category_name, `${it.warehouse} ${it.warehouse_name}`,
          it.frame_no || "-", it.qty, it.unit, it.cost_value, it.receive_date,
          it.age_days ?? "-", it.risk_score, it.carrying_cost_month, it.ai_action,
        ]),
        summary: { มูลค่าสต็อกรวม: dsData.summary.total_stock_value, มูลค่าสต็อกค้างเกิน180วัน: dsData.summary.dead_stock_value },
      })
    } else if (activeTab === "cashflow" && cfData) {
      exportReportToExcel({
        reportCode: "AI-CASHFLOW",
        reportTitle: "รายงานพยากรณ์กระแสเงินสด 90 วัน",
        params: { บริษัท: `${companyCode} — ${companyName}`, วันที่ฐานข้อมูล: cfData.anchor_date },
        headers: ["ช่วงเวลา", "ประมาณการเงินเข้า(ลูกหนี้)", "ประมาณการเงินออก(เจ้าหนี้)", "กระแสเงินสดสุทธิ", "สุทธิสะสม"],
        rows: cfData.forecast.map((p) => [p.label, p.inflow_ar, p.outflow_ap, p.net_flow, p.cumulative_net]),
        summary: { ลูกหนี้ค้างรับรวม: cfData.ar.total_open, เจ้าหนี้รอจ่ายรวม: cfData.ap.total_open, สุทธิ90วัน: cfData.summary_90d.net_90d },
      })
    } else if (activeTab === "nia-plan" && niaData) {
      exportReportToExcel({
        reportCode: "AI-BLUEPRINT",
        reportTitle: "โครงสร้างงบประมาณขอทุน NIA ARI Tech 75/25 (3 ชั้นระบบ)",
        params: { บริษัท: `${companyCode} — ${companyName}`, แผนงบ: niaData.budget_mode },
        headers: ["ขอบเขตชั้นระบบ", "หมวดค่าใช้จ่าย", "รายละเอียดงานวิจัย", "งบรวม", "NIA 75%", "บริษัท 25%"],
        rows: niaData.budget_rows.map((r) => [r.part, r.category, r.scope_note, r.total_thb, r.nia_75_thb, r.company_25_thb]),
        summary: { งบรวมโครงการ: niaData.budget_summary.total_budget, ขอทุนNIA: niaData.budget_summary.nia_75_total, บริษัทสมทบ: niaData.budget_summary.company_25_total },
      })
    }
  }, [activeTab, companyCode, companies, dsData, cfData, niaData, stockCategory])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        handleRefresh()
      } else if (e.key === "F10") {
        e.preventDefault()
        handleExportExcel()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [handleExit, handleRefresh, handleExportExcel])

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab)
    router.replace(`/ai-insights?tab=${tab}`)
  }

  const isLoading = activeTab === "dead-stock" ? dsLoading : activeTab === "cashflow" ? cfLoading : niaLoading
  const canExport = (activeTab === "dead-stock" && !!dsData?.items.length) || (activeTab === "cashflow" && !!cfData) || (activeTab === "nia-plan" && !!niaData)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Clean Top Header (Zero buttons/dropdowns on header bar) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5 flex items-center gap-2.5">
        <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <div>
          <h1 className="text-sm font-bold text-foreground leading-tight">
            ศูนย์วิเคราะห์ AI อัจฉริยะ — สต็อกค้าง กระแสเงินสด และแผนแพลตฟอร์ม AI 3 ชั้น
          </h1>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            วิเคราะห์ข้อมูลจริงแบบอ่านอย่างเดียว 100% เพื่อสนับสนุนการตัดสินใจและเชื่อมระบบขาย-บัญชี-ผลิต
          </p>
        </div>
      </div>

      {/* Navigation Tabs + Company Selector Bar */}
      <div className="shrink-0 bg-muted/30 border-b border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => switchTab("dead-stock")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              activeTab === "dead-stock" ? "bg-rose-600 text-white shadow-xs" : "bg-card border text-foreground hover:bg-muted"
            }`}
          >
            <Boxes className="w-3.5 h-3.5" /> 1. วิเคราะห์สต็อกค้าง (AI)
          </button>

          <button
            type="button"
            onClick={() => switchTab("cashflow")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              activeTab === "cashflow" ? "bg-indigo-600 text-white shadow-xs" : "bg-card border text-foreground hover:bg-muted"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" /> 2. พยากรณ์กระแสเงินสด &amp; ความเสี่ยง
          </button>

          <button
            type="button"
            onClick={() => switchTab("nia-plan")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              activeTab === "nia-plan" ? "bg-emerald-600 text-white shadow-xs" : "bg-card border text-foreground hover:bg-muted"
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> 3. แผน AI 3 ชั้น &amp; งบ NIA
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          <span className="text-muted-foreground">บริษัท:</span>
          <select
            value={companyCode}
            onChange={(e) => {
              setCompanyCode(e.target.value)
              setWarehouse("ALL")
              setPage(1)
            }}
            className="h-8 rounded border border-input bg-background px-2.5 text-xs font-medium focus:outline-none"
          >
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code === "ALL" ? c.name : `${c.code} — ${c.name}`}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Scrollable Content Workspace */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
        {errorMsg && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {activeTab === "dead-stock" && (
          <DeadStockTab
            data={dsData} loading={dsLoading}
            stockCategory={stockCategory} setStockCategory={setStockCategory}
            warehouse={warehouse} setWarehouse={setWarehouse}
            riskTier={riskTier} setRiskTier={setRiskTier}
            search={search} setSearch={setSearch}
            carryingRate={carryingRate} setCarryingRate={setCarryingRate}
            sortBy={sortBy} setSortBy={setSortBy}
            asOfDate={asOfDate} setAsOfDate={setAsOfDate}
            page={page} setPage={setPage}
          />
        )}
        {activeTab === "cashflow" && <CashflowTab data={cfData} loading={cfLoading} />}
        {activeTab === "nia-plan" && (
          <NiaRoadmapTab data={niaData} loading={niaLoading} budgetMode={budgetMode} setBudgetMode={setBudgetMode} />
        )}
      </div>

      {/* Standard OpSoft Bottom Action Bar */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs px-3 gap-1.5" onClick={handleExportExcel} disabled={!canExport}>
            <Download className="w-3.5 h-3.5 text-emerald-600" /> ส่งออก Excel (F10)
          </Button>
          <Button variant="outline" size="sm" className="h-8 text-xs px-3 gap-1.5" onClick={handleRefresh} disabled={isLoading}>
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} /> โหลดใหม่ (F5)
          </Button>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-[11px] text-muted-foreground">
            โหมดอ่านข้อมูลจริงอย่างเดียว • กด F3 เพื่อออก
          </span>
          <Button variant="outline" size="sm" className="h-8 text-xs px-3 gap-1.5 border-slate-300" onClick={handleExit}>
            <ArrowLeft className="w-3.5 h-3.5" /> ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function AiInsightsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังเตรียมศูนย์วิเคราะห์ AI อัจฉริยะ...</div>}>
      <AiInsightsContent />
    </Suspense>
  )
}
