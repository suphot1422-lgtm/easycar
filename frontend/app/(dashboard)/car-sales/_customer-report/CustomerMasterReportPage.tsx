"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Printer,
} from "lucide-react"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  BranchOption,
  CustomerReportItem,
  CustomerReportMode,
  CustomerReportSummary,
  LookupOption,
} from "./types"
import { CustomerReportFilterBar } from "./CustomerReportFilterBar"
import { CustomerReportPrintModal } from "./CustomerReportPrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface CustomerMasterReportPageProps {
  mode: CustomerReportMode
  reportTitle: string
  endpoint: string
  excelPrefix: string
}

function fmtMoney(v: number): string {
  return v.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function CustomerMasterReportPage({
  mode,
  reportTitle,
  endpoint,
  excelPrefix,
}: CustomerMasterReportPageProps) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const isGuarantor = mode === "CRR120C"
  const isStatusReport = mode === "CRR130C"

  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<BranchOption[]>([])
  const [statusTypes, setStatusTypes] = useState<LookupOption[]>([])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [statusType, setStatusType] = useState("ALL")
  const [custFrom, setCustFrom] = useState("")
  const [custTo, setCustTo] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<CustomerReportItem[]>([])
  const [summary, setSummary] = useState<CustomerReportSummary>({
    total_records: 0,
    total_salary: 0,
    total_other_income: 0,
    total_expense: 0,
    total_couple_income: 0,
    status_groups: [],
  })
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}${endpoint}/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches)) setBranches(d.branches)
        if (Array.isArray(d.status_types)) setStatusTypes(d.status_types)
      })
      .catch(() => {})
  }, [endpoint])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, limit: "2000" })
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (isStatusReport && statusType !== "ALL") qs.set("status_type", statusType)
      if (custFrom.trim()) qs.set("cust_from", custFrom.trim())
      if (custTo.trim()) qs.set("cust_to", custTo.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}${endpoint}?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลรายงานได้")
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      if (data.summary) setSummary(data.summary)
      setPage(1)
    } catch (err) {
      setItems([])
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, isStatusReport, statusType, custFrom, custTo, searchQuery, endpoint])

  useEffect(() => {
    const t = setTimeout(() => {
      fetchReport()
    }, 180)
    return () => clearTimeout(t)
  }, [fetchReport])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/car-sales")
  }, [clearGuard, router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (printOpen) setPrintOpen(false)
        else handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "Escape" && printOpen) {
        e.preventDefault()
        setPrintOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [printOpen, handleExit, fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const companyLabel = useMemo(() => {
    if (companyCode === "ALL") return "ทุกบริษัท"
    const found = companies.find((c) => c.code === companyCode)
    return found ? `${found.code} — ${found.name}` : companyCode
  }, [companyCode, companies])

  const branchLabel = useMemo(() => {
    if (branchCode === "ALL") return "ทุกสาขา"
    const found = branches.find(
      (b) => b.code === branchCode && (companyCode === "ALL" || !b.company_code || b.company_code === companyCode)
    )
    return found ? `${found.code} — ${found.name}` : branchCode
  }, [branchCode, branches, companyCode])

  const statusLabel = useMemo(() => {
    if (statusType === "ALL") return "ทุกประเภทสถานะ"
    if (statusType === "__EMPTY__") return "ไม่ระบุสถานะ"
    const found = statusTypes.find((s) => s.code === statusType)
    return found ? `${found.code} — ${found.name}` : statusType
  }, [statusType, statusTypes])

  const rangeLabel = useMemo(() => {
    if (!custFrom.trim() && !custTo.trim()) return "ทั้งหมด"
    return `${custFrom.trim() || "เริ่มต้น"} ถึง ${custTo.trim() || "สุดท้าย"}`
  }, [custFrom, custTo])

  const handleExportExcel = useCallback(() => {
    const baseHeaders = [
      "ลำดับ",
      "สถานะ",
      ...(isStatusReport ? ["ประเภทสถานะลูกค้า"] : []),
      isGuarantor ? "รหัสผู้ค้ำประกัน" : "รหัสลูกค้า",
      isGuarantor ? "ชื่อ-นามสกุลผู้ค้ำประกัน" : "ชื่อ-นามสกุลลูกค้า",
      "เพศ",
      "สถานภาพ",
      "วันเกิด",
      "ที่อยู่บรรทัด 1",
      "ที่อยู่บรรทัด 2",
      "รหัสไปรษณีย์",
      "โทรศัพท์",
      "เงินเดือน",
      "รายได้อื่น",
      "ค่าใช้จ่าย",
      "คู่สมรสทำงาน",
      "รายได้คู่สมรส",
      "บัตรประจำตัว 1",
      "เลขที่บัตร 1",
      "บัตรประจำตัว 2",
      "เลขที่บัตร 2",
    ]
    exportReportToExcel({
      reportCode: excelPrefix,
      reportTitle,
      params: {
        บริษัท: companyLabel,
        สาขา: branchLabel,
        ...(isStatusReport ? { ประเภทสถานะลูกค้า: statusLabel } : {}),
        ช่วงรหัส: rangeLabel,
      },
      headers: baseHeaders,
      rows: items.map((r, i) => [
        i + 1,
        (r.record_status || "").trim().toUpperCase() === "I" ? "ยกเลิก" : "ปกติ",
        ...(isStatusReport
          ? [r.status_type_code ? `${r.status_type_code} — ${r.status_type_name}` : "ไม่ระบุสถานะ"]
          : []),
        r.customer_code,
        r.customer_name || "-",
        r.sex_label,
        r.marital_label,
        r.birth_date || "-",
        r.address_1 || "-",
        r.address_2 || "-",
        r.zip_code || "-",
        r.phone || "-",
        r.salary,
        r.other_income,
        r.expense,
        r.couple_work_label,
        r.couple_income,
        r.id_card_1_name || "-",
        r.id_card_1_no || "-",
        r.id_card_2_name || "-",
        r.id_card_2_no || "-",
      ]),
      summary: {
        จำนวนรายการทั้งหมด: `${items.length.toLocaleString()} รายการ`,
        รวมเงินเดือน: fmtMoney(summary.total_salary),
        รวมรายได้อื่น: fmtMoney(summary.total_other_income),
        รวมค่าใช้จ่าย: fmtMoney(summary.total_expense),
        รวมรายได้คู่สมรส: fmtMoney(summary.total_couple_income),
      },
    })
  }, [
    isStatusReport,
    isGuarantor,
    excelPrefix,
    reportTitle,
    companyLabel,
    branchLabel,
    statusLabel,
    rangeLabel,
    items,
    summary,
  ])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden">
      {/* 1. Header Bar — Pure Thai, no program code badge, no action buttons in header */}
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900 dark:text-white">{reportTitle}</h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ทั้งหมด <strong className="text-slate-700 dark:text-slate-200">{items.length.toLocaleString()}</strong> รายการ
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium">
            {companyLabel} ({branchLabel})
          </span>
        </div>
      </div>

      {/* 2. Filter Bar (AS/400 DSPF parameters) */}
      <CustomerReportFilterBar
        mode={mode}
        companies={companies}
        branches={branches}
        statusTypes={statusTypes}
        companyCode={companyCode}
        branchCode={branchCode}
        statusType={statusType}
        custFrom={custFrom}
        custTo={custTo}
        searchQuery={searchQuery}
        loading={loading}
        onCompanyChange={setCompanyCode}
        onBranchChange={setBranchCode}
        onStatusTypeChange={setStatusType}
        onCustFromChange={setCustFrom}
        onCustToChange={setCustTo}
        onSearchChange={setSearchQuery}
        onRefresh={fetchReport}
      />

      {/* 2B. Status Summary Bar for CRR130C */}
      {isStatusReport && summary.status_groups.length > 0 && (
        <div className="shrink-0 px-4 py-1.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-semibold text-slate-600 dark:text-slate-400">สรุปตามสถานะลูกค้า:</span>
          {summary.status_groups.map((g) => (
            <button
              key={g.code || "__EMPTY__"}
              type="button"
              onClick={() => setStatusType(g.code || "__EMPTY__")}
              className={`px-2 py-0.5 rounded-full border cursor-pointer transition-colors ${
                statusType === (g.code || "__EMPTY__")
                  ? "bg-blue-600 text-white border-blue-600 font-semibold"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100"
              }`}
            >
              {g.code ? `${g.code} — ${g.name}` : "ไม่ระบุสถานะ"}:{" "}
              <strong>{g.count.toLocaleString()}</strong>
            </button>
          ))}
          {statusType !== "ALL" && (
            <button
              type="button"
              onClick={() => setStatusType("ALL")}
              className="px-2 py-0.5 rounded-full border border-slate-300 text-slate-600 hover:bg-slate-200 cursor-pointer"
            >
              แสดงทั้งหมด
            </button>
          )}
        </div>
      )}

      {/* Error Banner */}
      {errorMsg && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 3. Main Data Table */}
      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2 px-2.5 text-center w-10">#</th>
                  <th className="py-2 px-2 text-center w-16">สถานะ</th>
                  {isStatusReport && <th className="py-2 px-2.5 text-left w-28">สถานะลูกค้า</th>}
                  <th className="py-2 px-2.5 text-left w-24">{isGuarantor ? "รหัสผู้ค้ำ" : "รหัสลูกค้า"}</th>
                  <th className="py-2 px-2.5 text-left min-w-[170px]">{isGuarantor ? "ชื่อ-นามสกุลผู้ค้ำประกัน" : "ชื่อ-นามสกุลลูกค้า"}</th>
                  <th className="py-2 px-2 text-center w-14">เพศ</th>
                  <th className="py-2 px-2 text-center w-16">สถานภาพ</th>
                  <th className="py-2 px-2 text-center w-24">วันเกิด</th>
                  <th className="py-2 px-2.5 text-left min-w-[220px]">ที่อยู่ 1–2 / โทรศัพท์</th>
                  <th className="py-2 px-2.5 text-right w-24">เงินเดือน</th>
                  <th className="py-2 px-2.5 text-right w-24">รายได้อื่น</th>
                  <th className="py-2 px-2.5 text-right w-24">ค่าใช้จ่าย</th>
                  <th className="py-2 px-2.5 text-right w-28">รายได้คู่สมรส</th>
                  <th className="py-2 px-2.5 text-left min-w-[180px]">บัตรประจำตัว / เลขที่บัตร</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={isStatusReport ? 14 : 13} className="py-10 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                        <span>กำลังโหลดข้อมูลรายงาน...</span>
                      </div>
                    </td>
                  </tr>
                ) : pagedItems.length === 0 ? (
                  <tr>
                    <td colSpan={isStatusReport ? 14 : 13} className="py-10 text-center text-slate-400">
                      ไม่พบข้อมูลตามเงื่อนไขที่กำหนด
                    </td>
                  </tr>
                ) : (
                  pagedItems.map((r, idx) => {
                    const rowNo = (page - 1) * PAGE_SIZE + idx + 1
                    const addrSub = [
                      r.address_2,
                      r.zip_code ? `รหัสไปรษณีย์ ${r.zip_code}` : "",
                      r.phone ? `โทร. ${r.phone}` : "",
                    ]
                      .filter(Boolean)
                      .join(" • ")
                    return (
                      <tr
                        key={`${r.company_code}-${r.branch_code}-${r.customer_code}`}
                        className="hover:bg-blue-50/40 dark:hover:bg-slate-800/60 align-top"
                      >
                        <td className="py-1.5 px-2.5 text-center text-slate-400 font-mono">{rowNo}</td>
                        <td className="py-1.5 px-2 text-center">
                          {(r.record_status || "").trim().toUpperCase() === "I" ? (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10.5px] font-semibold">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10.5px] font-semibold">
                              ปกติ
                            </span>
                          )}
                        </td>
                        {isStatusReport && (
                          <td className="py-1.5 px-2.5">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-medium">
                              {r.status_type_code ? `${r.status_type_code} ${r.status_type_name}` : "ไม่ระบุ"}
                            </span>
                          </td>
                        )}
                        <td className="py-1.5 px-2.5 font-mono font-bold text-red-700 dark:text-red-400">
                          {r.customer_code}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100">{r.customer_name || "-"}</div>
                          {r.branch_code && (
                            <div className="text-[10.5px] text-slate-400">
                              สาขา {r.branch_code} {r.branch_name}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-center">{r.sex_label}</td>
                        <td className="py-1.5 px-2 text-center">{r.marital_label}</td>
                        <td className="py-1.5 px-2 text-center font-mono text-slate-700 dark:text-slate-300">
                          {r.birth_date || "-"}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <div className="text-slate-800 dark:text-slate-200">{r.address_1 || "-"}</div>
                          {addrSub && <div className="text-[10.5px] text-slate-500 mt-0.5">{addrSub}</div>}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{fmtMoney(r.salary)}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{fmtMoney(r.other_income)}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{fmtMoney(r.expense)}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono">
                          <div>{fmtMoney(r.couple_income)}</div>
                          <div className="text-[10px] text-slate-400">{r.couple_work_label}</div>
                        </td>
                        <td className="py-1.5 px-2.5">
                          <div className="text-slate-800 dark:text-slate-200">
                            {r.id_card_1_no ? (
                              <>
                                <span className="text-[10.5px] text-slate-500">{r.id_card_1_name}: </span>
                                <span className="font-mono font-medium">{r.id_card_1_no}</span>
                              </>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </div>
                          {r.id_card_2_no && (
                            <div className="text-[10.5px] text-slate-500 mt-0.5">
                              {r.id_card_2_name}: <span className="font-mono">{r.id_card_2_no}</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 4. Sticky Footer Action Bar (Pagination + Export Excel + Print + Exit F3) */}
      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <span>
            แสดงหน้า <strong>{page}</strong> / {totalPages} (หน้าละ {PAGE_SIZE} แถว • รวม {items.length.toLocaleString()} รายการ)
          </span>
          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportExcel}
            className="h-8 px-3 rounded border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออก Excel</span>
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => setPrintOpen(true)}
            className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์รายงาน</span>
          </button>
          <button
            type="button"
            onClick={handleExit}
            className="h-8 px-3.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      {/* Print Preview & Direct Print Modal */}
      <CustomerReportPrintModal
        open={printOpen}
        mode={mode}
        reportTitle={reportTitle}
        companyLabel={companyLabel}
        branchLabel={branchLabel}
        statusLabel={statusLabel}
        rangeLabel={rangeLabel}
        items={items}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  )
}
