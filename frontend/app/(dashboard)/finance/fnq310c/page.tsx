"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  AlertCircle,
  Info,
  X,
  Table2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { OrgLookupModal, OrgLookupItem } from "../components/OrgLookupModal"
import {
  FnCompanyOption,
  FnReportCatalogItem,
  formatAccountingNumber,
} from "../components/FnReportView.types"

type InquiryMode = "F1" | "F2" | "F3" | "F4" | "F5"

const INQUIRY_TABS: { id: InquiryMode; label: string }[] = [
  { id: "F1", label: "F1 ข้อความบรรทัดรายงาน" },
  { id: "F2", label: "F2 รหัสบัญชีในบรรทัด" },
  { id: "F3", label: "F3 สูตรคำนวณยอดรวม" },
  { id: "F4", label: "F4 รูปแบบรายงานที่คำนวณ" },
  { id: "F5", label: "F5 ข้อมูลงบการเงิน" },
]

const LAYOUT_OPTIONS = [
  { value: "01", label: "01 — เปรียบเทียบสะสมปัจจุบันและงวดก่อน" },
  { value: "02", label: "02 — เดือนปัจจุบันและสะสมเทียบงบประมาณ" },
  { value: "03", label: "03 — เดือนปัจจุบันและสะสมพร้อมสัดส่วน %" },
  { value: "04", label: "04 — เปรียบเทียบเดือนนี้-เดือนก่อน และปีนี้-ปีก่อน" },
  { value: "05", label: "05 — งบประมาณ-จริง-ผลต่าง พร้อมสัดส่วน %" },
  { value: "06", label: "06 — เปรียบเทียบ 5 กลุ่มข้อมูล" },
  { value: "07", label: "07 — สะสมเทียบต้นงวด-เดือนก่อน" },
  { value: "08", label: "08 — สะสมเทียบงบประมาณและปีที่แล้ว" },
  { value: "09", label: "09 — เดือนปัจจุบันเทียบงบประมาณและปีที่แล้ว" },
]

interface InquiryCol {
  header: string
  key: string
  align?: "left" | "center" | "right"
  width?: string
  type?: "text" | "number" | "currency" | "status" | "ref" | "badge"
}

export default function FNQ310CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [mode, setMode] = useState<InquiryMode>("F1")
  const [reportCode, setReportCode] = useState<string>("01")
  const [layout, setLayout] = useState<string>("01")
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [prefixCode, setPrefixCode] = useState<string>("")
  const [viewPeriod, setViewPeriod] = useState<"M" | "Y">("M")
  const [search, setSearch] = useState<string>("")

  const [companies, setCompanies] = useState<FnCompanyOption[]>([])
  const [catalog, setCatalog] = useState<FnReportCatalogItem[]>([])
  const [items, setItems] = useState<any[]>([])
  const [colHeaders, setColHeaders] = useState<string[]>([])
  const [reportNameTh, setReportNameTh] = useState<string>("")
  const [loading, setLoading] = useState<boolean>(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [emptyNotice, setEmptyNotice] = useState<string | null>(null)
  const [orgModalOpen, setOrgModalOpen] = useState<boolean>(false)

  useEffect(() => {
    const loadMeta = async () => {
      try {
        const [compRes, catRes] = await Promise.all([
          fetch("/api/v1/finance/companies"),
          fetch("/api/v1/finance/reports/catalog"),
        ])
        if (compRes.ok) {
          const raw = await compRes.json()
          const list = Array.isArray(raw) ? raw : raw.items || raw.companies || []
          const mapped: FnCompanyOption[] = list
            .map((c: any) => ({
              code: String(c.code ?? c.company_code ?? "").trim(),
              name: String(c.name ?? c.name_th ?? c.company_name ?? "").trim(),
              is_default: Boolean(c.is_default),
            }))
            .filter((c: FnCompanyOption) => c.code !== "")
          if (mapped.length > 0) {
            setCompanies(mapped)
            const def = mapped.find((c) => c.is_default || c.code === "99") || mapped[0]
            if (def?.code) setCompanyCode(def.code)
          }
        }
        if (catRes.ok) {
          const rawCat = await catRes.json()
          const list: FnReportCatalogItem[] = Array.isArray(rawCat) ? rawCat : rawCat.items || []
          if (list.length > 0) {
            setCatalog(list)
            setReportCode(list[0].report_code)
            if (list[0].layout_code) {
              setLayout(String(list[0].layout_code).padStart(2, "0"))
            }
          }
        }
      } catch {
        // Fallback defaults remain active
      }
    }
    loadMeta()
  }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    setEmptyNotice(null)
    try {
      const params = new URLSearchParams({
        mode,
        report_code: reportCode,
        layout,
        company_code: companyCode,
        view_period: viewPeriod,
      })
      if (prefixCode.trim()) {
        params.set("prefix_code", prefixCode.trim())
      }
      const res = await fetch(`/api/v1/finance/inquiry?${params.toString()}`)
      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(errJson?.detail || errJson?.message || "ไม่สามารถสอบถามข้อมูลงบการเงินได้")
      }
      const json = await res.json()
      const rows = Array.isArray(json.items) ? json.items : []
      setItems(rows)
      setColHeaders(Array.isArray(json.col_headers) ? json.col_headers : [])
      setReportNameTh(json.report_name_th || "")
      if ((json.is_empty || rows.length === 0) && json.message) {
        setEmptyNotice(json.message)
      }
    } catch (err: unknown) {
      setItems([])
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการสอบถามข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [mode, reportCode, layout, companyCode, prefixCode, viewPeriod])

  useEffect(() => {
    fetchData()
  }, [fetchData])
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" || e.key === "F2" || e.key === "F3" || e.key === "F4" || e.key === "F5") {
        e.preventDefault()
        setMode(e.key as InquiryMode)
      } else if (e.key === "F12") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router])

  const columns: InquiryCol[] = useMemo(() => {
    if (mode === "F1") {
      return [
        { header: "บรรทัด", key: "line_no", align: "center", width: "65px" },
        { header: "ข้อความภาษาไทย", key: "desc_th" },
        { header: "ข้อความภาษาอังกฤษ", key: "desc_en" },
        { header: "อ้างอิง", key: "ref_line", align: "center", width: "65px", type: "ref" },
        { header: "ประเภทค่า", key: "val_type", align: "center", width: "80px", type: "badge" },
        { header: "ย่อหน้า", key: "print_level", align: "center", width: "65px" },
        { header: "เส้นใต้", key: "underline", align: "center", width: "65px" },
        { header: "เครื่องหมาย", key: "amt_sign", align: "center", width: "80px" },
        { header: "สูตร 1", key: "formula_1", align: "center", width: "70px" },
        { header: "สูตร 2", key: "formula_2", align: "center", width: "70px" },
        { header: "เลย์เอาต์", key: "layout_code", align: "center", width: "70px" },
        { header: "สถานะ", key: "status", align: "center", width: "80px", type: "status" },
      ]
    }
    if (mode === "F2") {
      return [
        { header: "บรรทัด", key: "line_no", align: "center", width: "65px" },
        { header: "ชื่อรายการ", key: "desc_th" },
        { header: "ลำดับ", key: "seq_no", align: "center", width: "60px" },
        { header: "จากรหัสบัญชี", key: "acc_from", align: "center", width: "120px" },
        { header: "ถึงรหัสบัญชี", key: "acc_to", align: "center", width: "120px" },
        { header: "คำนวณ", key: "action_code", align: "center", width: "70px", type: "badge" },
        { header: "เข้าคอลัมน์", key: "to_col", align: "center", width: "80px" },
        { header: "หน่วยงาน", key: "org_code", align: "center", width: "90px" },
        { header: "ประเภทค่า", key: "val_type", align: "center", width: "80px" },
        { header: "สถานะ", key: "status", align: "center", width: "80px", type: "status" },
      ]
    }
    if (mode === "F3") {
      return [
        { header: "บรรทัด", key: "line_no", align: "center", width: "65px" },
        { header: "ชื่อรายการ", key: "desc_th" },
        { header: "ลำดับ", key: "seq_no", align: "center", width: "60px" },
        { header: "จากบรรทัด", key: "start_line", align: "center", width: "85px" },
        { header: "ถึงบรรทัด", key: "end_line", align: "center", width: "85px" },
        { header: "จากคอลัมน์", key: "from_col", align: "center", width: "85px" },
        { header: "เข้าคอลัมน์", key: "to_col", align: "center", width: "85px" },
        { header: "คำนวณ", key: "action_code", align: "center", width: "75px", type: "badge" },
        { header: "สถานะ", key: "status", align: "center", width: "80px", type: "status" },
      ]
    }
    if (mode === "F4") {
      return [
        { header: "บริษัท", key: "company_code", align: "center", width: "70px" },
        { header: "รหัสหน่วยงาน", key: "prefix_code", align: "center", width: "105px" },
        { header: "ชื่อหน่วยงาน", key: "org_name_th" },
        { header: "รหัสรายงาน", key: "report_code", align: "center", width: "90px", type: "badge" },
        { header: "ชื่อรายงาน", key: "report_name_th" },
        { header: "คำนวณ", key: "need_calc", align: "center", width: "80px", type: "badge" },
        { header: "สถานะ", key: "status", align: "center", width: "80px", type: "status" },
      ]
    }
    return [
      { header: "บรรทัด", key: "line_no", align: "center", width: "65px" },
      { header: "รายการ", key: "desc_th" },
      { header: colHeaders[0] || "คอลัมน์ 1", key: "col1", align: "right", width: "155px", type: "currency" },
      { header: colHeaders[1] || "คอลัมน์ 2", key: "col2", align: "right", width: "155px", type: "currency" },
      { header: colHeaders[2] || "คอลัมน์ 3", key: "col3", align: "right", width: "155px", type: "currency" },
    ]
  }, [mode, colHeaders])

  const filteredItems = useMemo(() => {
    let rows = [...items]
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      rows = rows.filter((item) =>
        Object.values(item).some(
          (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(q)
        )
      )
    }
    if (mode !== "F4") {
      rows.sort((a, b) => (Number(a.line_no) || 0) - (Number(b.line_no) || 0) || (Number(a.seq_no) || 0) - (Number(b.seq_no) || 0))
    }
    return rows
  }, [items, search, mode])

  const handleExportExcel = () => {
    if (filteredItems.length === 0) return
    exportReportToExcel({
      reportCode: "สอบถามงบการเงิน",
      reportTitle: `สอบถามข้อมูลงบการเงินตามรูปแบบ (${INQUIRY_TABS.find((t) => t.id === mode)?.label || mode})`,
      params: {
        รายงาน: `${reportCode}${reportNameTh ? ` — ${reportNameTh}` : ""}`,
        เลย์เอาต์: layout,
        บริษัท: companyCode,
        ...(prefixCode ? { หน่วยงาน: prefixCode } : {}),
        ...(mode === "F5" ? { ช่วงเวลา: viewPeriod === "M" ? "รายเดือน" : "สะสมทั้งปี" } : {}),
      },
      headers: columns.map((c) => c.header),
      rows: filteredItems.map((row) =>
        columns.map((c) => {
          const val = row[c.key]
          if (c.type === "currency") return Number(val) || 0
          return val !== null && val !== undefined ? String(val) : ""
        })
      ),
    })
  }

  const renderCell = (row: any, col: InquiryCol) => {
    const valFlag = String(row.val_flag ?? row.val_type ?? "").trim().toUpperCase()
    const isHdr = valFlag === "0" || valFlag === "H"

    if (mode === "F5" && col.key === "desc_th") {
      const indent = Math.max(1, Math.min(5, Number(row.print_indent || 1)))
      return (
        <div style={{ paddingLeft: `${(indent - 1) * 16}px` }}>
          {String(row.desc_th || row.desc_en || "-").trim()}
        </div>
      )
    }

    const val = row[col.key]
    if (col.type === "ref") {
      const n = Number(val)
      return !val || isNaN(n) || n === 0 ? "" : String(n)
    }
    if (col.type === "currency") {
      if (isHdr) return ""
      const num = Number(val) || 0
      return (
        <span className={cn("tabular-nums", num < 0 && "text-rose-700 dark:text-rose-400 font-semibold")}>
          {formatAccountingNumber(num)}
        </span>
      )
    }
    if (col.type === "status") {
      const s = String(val || "").trim().toUpperCase()
      const active = s === "A" || s === ""
      return (
        <Badge className={cn("text-[10px] px-1.5 py-0.5", active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600")}>
          {active ? "ใช้งาน" : "ยกเลิก"}
        </Badge>
      )
    }
    if (col.type === "badge") {
      return val ? (
        <Badge variant="outline" className="font-mono text-[10px] bg-slate-50 border-slate-300">
          {String(val).trim()}
        </Badge>
      ) : "-"
    }
    return val !== null && val !== undefined && String(val).trim() !== "" ? String(val).trim() : "-"
  }
  const activeCompName = companies.find((c) => c.code === companyCode)?.name || companyCode

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50/50 dark:bg-slate-950 rounded-md border border-slate-200 dark:border-slate-800">
      {/* Zero-Action Top Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0">
            <Table2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
              สอบถามข้อมูลงบการเงินตามรูปแบบ
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {activeCompName} • รายงาน {reportCode}{reportNameTh ? ` (${reportNameTh})` : ""} • เลย์เอาต์ {layout}
            </p>
          </div>
        </div>
      </div>

      {/* Inline Horizontal h-7 Criteria Bar & 5 Function Tabs */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3.5 py-2 space-y-2 shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              รายงาน
            </label>
            <select
              value={reportCode}
              onChange={(e) => {
                const code = e.target.value
                setReportCode(code)
                const found = catalog.find((r) => r.report_code === code)
                if (found?.layout_code) {
                  setLayout(String(found.layout_code).padStart(2, "0"))
                }
              }}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
            >
              {catalog.length === 0 ? (
                <option value="01">01 — งบการเงินหลัก</option>
              ) : (
                catalog.map((r) => (
                  <option key={r.report_code} value={r.report_code}>
                    {r.report_code} — {r.name_th}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              เลย์เอาต์
            </label>
            <select
              value={layout}
              onChange={(e) => setLayout(e.target.value)}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
            >
              {LAYOUT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              บริษัท
            </label>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
            >
              {companies.length === 0 ? (
                <option value="99">99 — บริษัทหลัก</option>
              ) : (
                companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              หน่วยงาน
            </label>
            <Input
              value={prefixCode}
              onChange={(e) => setPrefixCode(e.target.value)}
              placeholder="ทั้งหมด"
              className="h-7 flex-1 min-w-0 text-xs font-mono px-2"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => setOrgModalOpen(true)}
              className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
              title="ค้นหาหน่วยงาน"
            >
              <Search className="w-3.5 h-3.5" />
            </Button>
            {prefixCode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrefixCode("")}
                className="h-7 px-1.5 text-xs shrink-0"
              >
                <X className="w-3 h-3" />
              </Button>
            )}
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ค้นหา
            </label>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="กรองข้อมูล..."
              className="h-7 flex-1 min-w-0 text-xs px-2"
            />
          </div>
        </div>

        {/* 5-Tab Bar + F5 Period Switch */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1 overflow-x-auto">
            {INQUIRY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors",
                  mode === tab.id
                    ? "bg-rose-600 text-white font-semibold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mode === "F5" && (
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded">
              <button
                type="button"
                onClick={() => setViewPeriod("M")}
                className={cn(
                  "px-2.5 py-0.5 rounded text-xs font-semibold transition-colors",
                  viewPeriod === "M" ? "bg-white dark:bg-slate-900 text-rose-700 shadow-xs" : "text-slate-600"
                )}
              >
                รายเดือน
              </button>
              <button
                type="button"
                onClick={() => setViewPeriod("Y")}
                className={cn(
                  "px-2.5 py-0.5 rounded text-xs font-semibold transition-colors",
                  viewPeriod === "Y" ? "bg-white dark:bg-slate-900 text-rose-700 shadow-xs" : "text-slate-600"
                )}
              >
                สะสม
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!errorMsg && emptyNotice && (
          <div className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300 font-medium flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{emptyNotice}</span>
          </div>
        )}
      </div>

      {/* Table Area (Internal Scroll Only) */}
      <div className="flex-1 min-h-0 overflow-auto bg-white dark:bg-slate-900 p-2">
        <div id="fnq310-printable" className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                {columns.map((col, idx) => (
                  <TableHead
                    key={idx}
                    className={cn(
                      "text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1 px-2 border-l border-slate-200/80 dark:border-slate-700 first:border-l-0 whitespace-nowrap",
                      col.align === "center" && "text-center",
                      col.align === "right" && "text-right"
                    )}
                    style={{ width: col.width }}
                  >
                    {col.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="h-44 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลสอบถาม...
                  </TableCell>
                </TableRow>
              ) : filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="h-36 text-center text-xs text-slate-400">
                    ไม่พบรายการข้อมูลตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                filteredItems.map((row, idx) => {
                  const vf = String(row.val_flag ?? row.val_type ?? "").trim().toUpperCase()
                  const isHdr = mode === "F5" && (vf === "0" || vf === "H")
                  const underline = mode === "F5" ? String(row.underline_flag ?? "").trim() : ""
                  return (
                    <TableRow
                      key={idx}
                      className={cn(
                        "h-7 border-b border-slate-100 dark:border-slate-800 text-xs divide-x divide-slate-100 dark:divide-slate-800",
                        isHdr ? "bg-slate-50 font-bold text-slate-900" : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      )}
                    >
                      {columns.map((col, cIdx) => {
                        const isCurrency = col.type === "currency"
                        return (
                          <TableCell
                            key={cIdx}
                            className={cn(
                              "py-1 px-2",
                              col.align === "center" && "text-center",
                              col.align === "right" && "text-right font-mono",
                              col.key === "line_no" && "font-mono text-slate-500",
                              isCurrency && underline === "1" && "border-b border-slate-700",
                              isCurrency && underline === "2" && "border-b-4 border-double border-slate-900 font-bold"
                            )}
                          >
                            {renderCell(row, col)}
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0 text-xs">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={fetchData} disabled={loading} className="h-7 px-2.5 text-xs">
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            รีเฟรช
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={filteredItems.length === 0}
            className="h-7 px-2.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => printElement("fnq310-printable", "สอบถามข้อมูลงบการเงินตามรูปแบบ")}
            disabled={filteredItems.length === 0}
            className="h-7 px-2.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5 mr-1" />
            พิมพ์
          </Button>
          <span className="text-slate-600 dark:text-slate-400 px-2 font-medium">
            รวม <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{filteredItems.length.toLocaleString()}</span> รายการ
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { clearGuard(); router.push("/finance") }}
          className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shrink-0"
        >
          <LogOut className="h-3.5 w-3.5 mr-1" />
          ออก (F12)
        </Button>
      </div>

      <OrgLookupModal
        open={orgModalOpen}
        onOpenChange={setOrgModalOpen}
        companyCode={companyCode}
        onSelect={(org: OrgLookupItem) => setPrefixCode(org.prefix_code)}
      />
    </div>
  )
}
