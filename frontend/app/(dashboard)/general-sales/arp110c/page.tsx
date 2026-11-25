"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Filter,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn, formatCurrency } from "@/lib/utils"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  Arp110SourceItem,
  Arp110Status,
  Arp110SummaryItem,
  LookupOption,
} from "./types"
import { Arp110Tables } from "./Arp110Tables"
import { Arp110ConfirmModal } from "./Arp110ConfirmModal"

const PAGE_SIZE = 10
const MONTH_NUMS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"]

export default function Arp110PostSalesAnalysisPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const curYear2 = String(new Date().getFullYear()).slice(-2)
  const curMonth2 = String(new Date().getMonth() + 1).padStart(2, "0")
  const yearOptions = useMemo(() => {
    const y = Number(curYear2)
    return [y, y - 1, y - 2, y - 3].map((v) => String(v).padStart(2, "0"))
  }, [curYear2])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [selectedYear, setSelectedYear] = useState(curYear2)
  const [selectedMonth, setSelectedMonth] = useState(curMonth2)
  const month = `${selectedMonth}/${selectedYear}`
  const [search, setSearch] = useState("")
  const [docTypeFilter, setDocTypeFilter] = useState("ALL")
  const [activeTab, setActiveTab] = useState<"SOURCE" | "SUMMARY">("SOURCE")
  const [page, setPage] = useState(1)

  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่" },
  ])

  const [status, setStatus] = useState<Arp110Status | null>(null)
  const [sourceItems, setSourceItems] = useState<Arp110SourceItem[]>([])
  const [summaryItems, setSummaryItems] = useState<Arp110SummaryItem[]>([])
  const [selectedPendingKeys, setSelectedPendingKeys] = useState<Set<string>>(new Set())
  const [selectedPostedKeys, setSelectedPostedKeys] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmMode, setConfirmMode] = useState<"EXECUTE" | "RESET" | null>(null)
  const [errorMsg, setErrorMsg] = useState("")
  const [successMsg, setSuccessMsg] = useState("")

  const handleExit = useCallback(() => {
    clearGuard()
    router.replace("/general-sales")
  }, [clearGuard, router])

  // โหลดรายการบริษัทและสาขา
  useEffect(() => {
    fetch(`/api/v1/general-sales/lookups/arm110-options?company_code=${encodeURIComponent(companyCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.companies?.length) setCompanies(d.companies)
        if (d?.branches?.length) setBranches(d.branches)
      })
      .catch(() => {})
  }, [companyCode])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setErrorMsg("")
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        month,
      })
      if (search.trim()) qs.set("search", search.trim())
      const [stRes, srcRes, sumRes] = await Promise.all([
        fetch(`/api/v1/general-sales/arp110c/status?${qs.toString()}`),
        fetch(`/api/v1/general-sales/arp110c/pending?${qs.toString()}`),
        fetch(`/api/v1/general-sales/arp110c/processed?${qs.toString()}`),
      ])
      if (!stRes.ok) {
        const err = await stRes.json().catch(() => ({}))
        setErrorMsg(err.detail || "ไม่สามารถโหลดข้อมูลประมวลผลประจำเดือนได้")
        return
      }
      const [stData, srcData, sumData] = await Promise.all([
        stRes.json(),
        srcRes.ok ? srcRes.json() : { items: [] },
        sumRes.ok ? sumRes.json() : { items: [] },
      ])
      setStatus(stData)
      setSourceItems(Array.isArray(srcData.items) ? srcData.items : [])
      setSummaryItems(Array.isArray(sumData.items) ? sumData.items : [])
      setSelectedPendingKeys(new Set())
      setSelectedPostedKeys(new Set())
      setPage(1)
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, month, search])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleConfirmAction = useCallback(async () => {
    if (!confirmMode) return
    setBusy(true)
    setErrorMsg("")
    setSuccessMsg("")
    try {
      const url =
        confirmMode === "EXECUTE"
          ? "/api/v1/general-sales/arp110c/execute"
          : "/api/v1/general-sales/arp110c/reset"
      const chosenKeys =
        confirmMode === "EXECUTE"
          ? Array.from(selectedPendingKeys)
          : Array.from(selectedPostedKeys)
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          month,
          ...(chosenKeys.length > 0 ? { selected_keys: chosenKeys } : {}),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.detail || "ไม่สามารถดำเนินการประมวลผลได้")
      } else {
        setSuccessMsg(data.message || "ดำเนินการเรียบร้อยแล้ว")
        if (confirmMode === "EXECUTE") setActiveTab("SUMMARY")
        if (confirmMode === "RESET") setActiveTab("SOURCE")
        await loadAll()
      }
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อระหว่างประมวลผล")
    } finally {
      setBusy(false)
      setConfirmMode(null)
    }
  }, [confirmMode, companyCode, branchCode, month, selectedPendingKeys, selectedPostedKeys, loadAll])

  // คีย์ลัดมาตรฐาน (F3 ออก, F5 รีเฟรช, F9 ล้างผล, F10 ประมวลผล)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmMode) {
        if (e.key === "Escape" && !busy) setConfirmMode(null)
        return
      }
      if (e.key === "F3") {
        e.preventDefault()
        handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        loadAll()
      } else if (e.key === "F10" && (status?.pending_count ?? 0) > 0) {
        e.preventDefault()
        setConfirmMode("EXECUTE")
      } else if (e.key === "F9" && (status?.posted_source_count ?? 0) > 0) {
        e.preventDefault()
        setConfirmMode("RESET")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [confirmMode, busy, handleExit, loadAll, status])

  const docTypeOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const it of [...sourceItems, ...summaryItems]) {
      const k = `${it.doc_type}|${it.doc_type_label}`
      if (!map.has(k)) map.set(k, `${it.doc_type} · ${it.doc_type_label}`)
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }))
  }, [sourceItems, summaryItems])

  const filteredSourceItems = useMemo(
    () =>
      docTypeFilter === "ALL"
        ? sourceItems
        : sourceItems.filter((it) => `${it.doc_type}|${it.doc_type_label}` === docTypeFilter),
    [sourceItems, docTypeFilter]
  )
  const filteredSummaryItems = useMemo(
    () =>
      docTypeFilter === "ALL"
        ? summaryItems
        : summaryItems.filter((it) => `${it.doc_type}|${it.doc_type_label}` === docTypeFilter),
    [summaryItems, docTypeFilter]
  )

  const currentItems = activeTab === "SOURCE" ? filteredSourceItems : filteredSummaryItems
  const currentSelected = activeTab === "SOURCE" ? selectedPendingKeys : selectedPostedKeys
  const setCurrentSelected = activeTab === "SOURCE" ? setSelectedPendingKeys : setSelectedPostedKeys
  const activeCount = currentItems.length
  const totalPages = Math.max(1, Math.ceil(activeCount / PAGE_SIZE))

  const handleToggleKey = useCallback(
    (key: string) => {
      setCurrentSelected((prev) => {
        const next = new Set(prev)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
      })
    },
    [setCurrentSelected]
  )

  const handleToggleAll = useCallback(() => {
    setCurrentSelected((prev) => {
      if (currentItems.length > 0 && currentItems.every((it) => prev.has(it.row_key))) {
        return new Set()
      }
      return new Set(currentItems.map((it) => it.row_key))
    })
  }, [currentItems, setCurrentSelected])

  const tabTotalAmount = useMemo(
    () => currentItems.reduce((sum, it) => sum + (it.total_amount || 0), 0),
    [currentItems]
  )

  return (
    <div className="flex flex-col h-[calc(100vh-3.75rem)] bg-slate-50/70 dark:bg-slate-950 overflow-hidden">
      {/* หัวหน้าจอ (ภาษาไทยล้วน ไม่มีปุ่มบนหัวหน้าจอ) */}
      <div className="px-4 py-2.5 bg-card border-b border-border shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-blue-600/10 text-blue-600 flex items-center justify-center shrink-0">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
              รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย
            </h1>
            <p className="text-[11px] text-muted-foreground">
              รวบรวมและโอนรายการขายสินค้าและรับคืนประจำเดือนเข้าแฟ้มสรุปวิเคราะห์การขายรายเดือนและรายวัน
            </p>
          </div>
        </div>
      </div>

      {/* แถบเงื่อนไขประมวลผล (เลือกบริษัท สาขา เดือนประมวลผล และค้นหา) */}
      <div className="px-4 py-2.5 bg-card border-b border-border shrink-0 space-y-2 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">บริษัท</span>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
            >
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">สาขา</span>
            <select
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
            >
              <option value="ALL">ทุกสาขา</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">ปี</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs font-mono font-semibold text-center"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เดือน</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs font-mono font-semibold text-center"
              >
                {MONTH_NUMS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขที่เอกสาร, ลูกค้า, สินค้า, เลขตัวถัง..."
                className="h-7 pl-8 text-xs"
              />
            </div>
          </div>
        </div>

        {/* แถบสรุปสถานะประจำเดือน */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <div className="px-2.5 py-1 rounded border bg-amber-50/70 border-amber-200 text-amber-900 font-semibold">
            รอโอน: <span className="font-mono font-bold">{status?.pending_count ?? 0}</span> รายการ (
            <span className="font-mono">{formatCurrency(status?.pending_amount ?? 0)}</span> บาท)
          </div>
          <div className="px-2.5 py-1 rounded border bg-emerald-50/70 border-emerald-200 text-emerald-800 font-semibold">
            ในแฟ้มวิเคราะห์ขาย: <span className="font-mono font-bold">{status?.processed_count ?? 0}</span> รายการ (
            <span className="font-mono">{formatCurrency(status?.processed_amount ?? 0)}</span> บาท)
          </div>
          <div className="px-2.5 py-1 rounded border bg-slate-100 border-slate-200 text-slate-700 font-medium">
            {status?.status_text || "กำลังตรวจสอบข้อมูล..."}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* แท็บสลับดูรายการต้นทางและแฟ้มสรุปวิเคราะห์ขาย */}
      <div className="flex-1 min-h-0 flex flex-col px-4 py-2.5 overflow-hidden">
        <div className="flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-900 border-b shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("SOURCE")
                  setPage(1)
                }}
                className={cn(
                  "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
                  activeTab === "SOURCE"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                )}
              >
                <Database className="w-3.5 h-3.5" />
                รายการขายสินค้าที่รอประมวลผล ({filteredSourceItems.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("SUMMARY")
                  setPage(1)
                }}
                className={cn(
                  "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
                  activeTab === "SUMMARY"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                )}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                แฟ้มข้อมูลวิเคราะห์ขาย (ประวัติที่โอนแล้ว) ({filteredSummaryItems.length})
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1">
                <Filter className="w-3 h-3" />
                ประเภทเอกสาร:
              </span>
              <select
                value={docTypeFilter}
                onChange={(e) => {
                  setDocTypeFilter(e.target.value)
                  setPage(1)
                }}
                className="h-6.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0 font-medium cursor-pointer"
              >
                <option value="ALL">ทั้งหมด</option>
                {docTypeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* แถบเลือกทั้งหมด + สรุปจำนวนรายการ (เหมือน APP110C ภาพที่ 3–4) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b bg-white dark:bg-slate-900 text-xs shrink-0">
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={currentItems.length === 0}
                onClick={handleToggleAll}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-[11px] font-semibold disabled:opacity-50"
              >
                <input
                  type="checkbox"
                  readOnly
                  checked={currentItems.length > 0 && currentItems.every((it) => currentSelected.has(it.row_key))}
                  className="pointer-events-none accent-blue-600"
                />
                <span>เลือกทั้งหมด</span>
              </button>
              <span className="text-[11px] text-slate-600 dark:text-slate-400">
                {activeTab === "SOURCE" ? (
                  <>
                    เลือก <strong className="font-mono text-blue-700">{currentSelected.size}</strong> จาก{" "}
                    <strong className="font-mono">{currentItems.length}</strong> รายการ
                  </>
                ) : (
                  <>
                    รายการสะสมในแฟ้มวิเคราะห์: <strong className="font-mono text-slate-900 dark:text-slate-100">{currentItems.length}</strong> รายการ | มูลค่าสะสม:{" "}
                    <strong className="font-mono text-emerald-700">฿{formatCurrency(tabTotalAmount)}</strong>
                    {currentSelected.size > 0 && (
                      <span className="ml-2 text-rose-700 font-semibold">
                        (เลือกคืนค่า {currentSelected.size} รายการ)
                      </span>
                    )}
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto">
            <Arp110Tables
              activeTab={activeTab}
              loading={loading}
              items={currentItems}
              selectedKeys={currentSelected}
              onToggleKey={handleToggleKey}
              onToggleAll={handleToggleAll}
              page={page}
              pageSize={PAGE_SIZE}
            />
          </div>

          {/* แถบแบ่งหน้า */}
          <div className="flex items-center justify-between px-3 py-1.5 border-t bg-muted/10 text-[11px] shrink-0">
            <span className="text-muted-foreground">
              แสดง <strong className="font-mono text-foreground">{activeCount}</strong> รายการ · ยอดขายรวม{" "}
              <strong className="font-mono text-emerald-700">
                {formatCurrency(status?.total_sales_amount ?? 0)}
              </strong>{" "}
              บาท · ยอดรับคืน{" "}
              <strong className="font-mono text-rose-700">
                {formatCurrency(status?.total_return_amount ?? 0)}
              </strong>{" "}
              บาท
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-muted-foreground">
                หน้า {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* แถบปุ่มคำสั่งด้านล่างแถวเดียว (เหมือน APP110C ภาพที่ 1) */}
      <div className="px-4 py-1.5 border-t border-border bg-card flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || ((status?.posted_source_count ?? 0) === 0 && (status?.processed_count ?? 0) === 0)}
            onClick={() => setConfirmMode("RESET")}
            className="h-7 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            คืนค่ากลับไปรอประมวลผล (F9)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy || (status?.pending_count ?? 0) === 0}
            onClick={() => setConfirmMode("EXECUTE")}
            className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            เริ่มประมวลผลข้อมูล (Enter / F10)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={loadAll}
            className="h-7 px-2.5 text-xs gap-1"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleExit}
          className="h-7 px-3 text-xs bg-slate-100 hover:bg-slate-200 border-slate-300 gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          ออก (F3)
        </Button>
      </div>

      <Arp110ConfirmModal
        mode={confirmMode}
        status={status}
        selectedCount={confirmMode === "EXECUTE" ? selectedPendingKeys.size : selectedPostedKeys.size}
        busy={busy}
        onClose={() => setConfirmMode(null)}
        onConfirm={handleConfirmAction}
      />
    </div>
  )
}
