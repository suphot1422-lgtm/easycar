"use client"

import { Suspense, useCallback, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { AlertCircle, Boxes, Building2, Layers, Sparkles, TrendingUp } from "lucide-react"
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
  const [warehouse, setWarehouse] = useState("ALL")
  const [riskTier, setRiskTier] = useState("ALL")
  const [search, setSearch] = useState("")
  const [carryingRate, setCarryingRate] = useState(12)
  const [sortBy, setSortBy] = useState("risk_desc")
  const [page, setPage] = useState(1)

  const [cfData, setCfData] = useState<CashflowResponse | null>(null)
  const [cfLoading, setCfLoading] = useState(false)
  const [niaData, setNiaData] = useState<NiaBlueprintResponse | null>(null)
  const [niaLoading, setNiaLoading] = useState(false)

  useEffect(() => {
    if (rawTab === "dead-stock" || rawTab === "cashflow" || rawTab === "nia-plan") {
      setActiveTab(rawTab)
    }
  }, [rawTab])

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
        warehouse,
        risk_tier: riskTier,
        carrying_rate_pct: String(carryingRate),
        sort_by: sortBy,
        page: String(page),
        page_size: "10",
      })
      if (search.trim()) params.set("search", search.trim())
      const res = await fetch(`${getAiApiBase()}/ai-insights/dead-stock?${params}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลวิเคราะห์ Dead Stock ได้")
      setDsData(await res.json())
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setDsLoading(false)
    }
  }, [companyCode, warehouse, riskTier, search, carryingRate, sortBy, page])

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
        `${getAiApiBase()}/ai-insights/nia-blueprint?company_code=${encodeURIComponent(companyCode)}`
      )
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลแผนพัฒนา 2 ส่วนและงบ NIA ได้")
      setNiaData(await res.json())
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setNiaLoading(false)
    }
  }, [companyCode])

  useEffect(() => {
    if (activeTab === "dead-stock") loadDeadStock()
    else if (activeTab === "cashflow") loadCashflow()
    else loadNiaBlueprint()
  }, [activeTab, loadDeadStock, loadCashflow, loadNiaBlueprint])

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab)
    router.replace(`/ai-insights?tab=${tab}`)
  }

  return (
    <div className="space-y-3 pb-4">
      {/* Corporate Header Banner (Zero buttons on top header per AGENTS.md) */}
      <div className="rounded-lg border border-slate-800 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-white/10 text-amber-300 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold leading-tight">
              ศูนย์วิเคราะห์ AI อัจฉริยะ — Dead Stock, กระแสเงินสด และแผนขอทุน 2 ส่วน
            </h1>
            <p className="text-[11px] text-slate-300 mt-0.5">
              ต้นแบบ AI วิเคราะห์จากฐานข้อมูลจริงของบริษัท (อ่านอย่างเดียว ปลอดภัย 100%)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Building2 className="w-4 h-4 text-slate-300 shrink-0" />
          <select
            value={companyCode}
            onChange={(e) => {
              setCompanyCode(e.target.value)
              setWarehouse("ALL")
              setPage(1)
            }}
            className="h-8 rounded border border-slate-600 bg-slate-800 text-white px-2.5 text-xs font-medium focus:outline-none"
          >
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code === "ALL" ? c.name : `${c.code} — ${c.name}`}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Inline Soft-Red Alert Banner */}
      {errorMsg && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b pb-2">
        <button
          type="button"
          onClick={() => switchTab("dead-stock")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            activeTab === "dead-stock"
              ? "bg-rose-600 text-white shadow-xs"
              : "bg-card border text-foreground hover:bg-muted"
          }`}
        >
          <Boxes className="w-3.5 h-3.5" />
          1. วิเคราะห์ Dead Stock AI
        </button>

        <button
          type="button"
          onClick={() => switchTab("cashflow")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            activeTab === "cashflow"
              ? "bg-indigo-600 text-white shadow-xs"
              : "bg-card border text-foreground hover:bg-muted"
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          2. พยากรณ์กระแสเงินสด &amp; Anomaly
        </button>

        <button
          type="button"
          onClick={() => switchTab("nia-plan")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            activeTab === "nia-plan"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-card border text-foreground hover:bg-muted"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          3. แผนพัฒนา AI 2 ส่วน &amp; งบ NIA
        </button>
      </div>

      {/* Active Tab View */}
      {activeTab === "dead-stock" && (
        <DeadStockTab
          data={dsData}
          loading={dsLoading}
          warehouse={warehouse}
          setWarehouse={setWarehouse}
          riskTier={riskTier}
          setRiskTier={setRiskTier}
          search={search}
          setSearch={setSearch}
          carryingRate={carryingRate}
          setCarryingRate={setCarryingRate}
          sortBy={sortBy}
          setSortBy={setSortBy}
          page={page}
          setPage={setPage}
        />
      )}
      {activeTab === "cashflow" && <CashflowTab data={cfData} loading={cfLoading} />}
      {activeTab === "nia-plan" && <NiaRoadmapTab data={niaData} loading={niaLoading} />}
    </div>
  )
}

export default function AiInsightsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-xs text-muted-foreground">
          กำลังเตรียมศูนย์วิเคราะห์ AI อัจฉริยะ...
        </div>
      }
    >
      <AiInsightsContent />
    </Suspense>
  )
}
