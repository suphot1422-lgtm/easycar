"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  FileSpreadsheet,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  fmtThaiInt,
  fmtThaiMoney,
  getMonthStartDmy,
  getTodayDmy,
  RED_API_BASE,
} from "../_shared/redUtils"
import { Rpm230DetailModal } from "./Rpm230DetailModal"
import { Rpm230EntryView } from "./Rpm230EntryView"
import { Rpm230PrintModal } from "./Rpm230PrintModal"
import {
  EntryDraftState,
  PendingAdvanceItem,
  PrintReturnData,
  ReturnDetail,
  ReturnListItem,
  ReturnListSummary,
  Rpm230LookupOptions,
  YearModeFilter,
} from "./types"

const PAGE_SIZE = 10

function buildEmptyDraft(companyCode: string, branchCode: string): EntryDraftState {
  return {
    company_code: companyCode !== "ALL" ? companyCode : "99",
    branch_code: branchCode !== "ALL" ? branchCode : "00",
    department: "01",
    doc_date: getTodayDmy(),
    doc_no: 0,
    doc_no_fmt: "",
    year_mode: "ge19",
    adv_year: "",
    adv_no: "",
  }
}

export default function RPM230CPage() {
  const router = useRouter()
  const [options, setOptions] = useState<Rpm230LookupOptions>({
    companies: [
      { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
      { code: "88", name: "บัญชีผู้บริหาร" },
    ],
    branches: [],
    departments: [{ code: "01", name: "แผนกขาย" }],
  })

  const [screen, setScreen] = useState<"list" | "entry">("list")
  const [isEdit, setIsEdit] = useState(false)

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [department, setDepartment] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [yearModeFilter, setYearModeFilter] = useState<YearModeFilter>("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionFilter, setActionFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<ReturnListItem[]>([])
  const [summary, setSummary] = useState<ReturnListSummary>({
    total_count: 0,
    ge19_count: 0,
    le18_count: 0,
    total_amount: 0,
  })
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageMsg, setPageMsg] = useState<string | null>(null)
  const [selectedRow, setSelectedRow] = useState<ReturnListItem | null>(null)

  const [draft, setDraft] = useState<EntryDraftState>(() => buildEmptyDraft("99", "00"))
  const [existingItems, setExistingItems] = useState<PendingAdvanceItem[]>([])

  const [detailData, setDetailData] = useState<ReturnDetail | null>(null)
  const [detailCancelMode, setDetailCancelMode] = useState(false)
  const [printData, setPrintData] = useState<PrintReturnData | null>(null)
  const [openPrint, setOpenPrint] = useState(false)

  useEffect(() => {
    fetch(`${RED_API_BASE}/lookup/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setOptions({
            companies: d.companies || [],
            branches: d.branches || [],
            departments: d.departments || [],
            provinces: d.provinces || [],
          })
        }
      })
      .catch(() => {})
  }, [])

  const fetchReturns = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        department,
        date_from: dateFrom,
        date_to: dateTo,
        year_mode: yearModeFilter,
        status_filter: statusFilter,
        action_filter: actionFilter,
        limit: "500",
        offset: "0",
      })
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${RED_API_BASE}/rpm230c/returns?${qs.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถโหลดรายการคืนเงินทดรองจ่ายได้")
      setItems(data.items || [])
      if (data.summary) setSummary(data.summary)
      setPage(1)
    } catch (e: unknown) {
      setPageError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, department, dateFrom, dateTo, yearModeFilter, statusFilter, actionFilter, search])

  useEffect(() => {
    if (screen === "list") {
      const t = setTimeout(fetchReturns, 150)
      return () => clearTimeout(t)
    }
  }, [screen, fetchReturns])

  const filteredBranches = useMemo(() => {
    if (companyCode === "ALL") return options.branches
    const matched = options.branches.filter((b) => b.company_code === companyCode)
    return matched.length > 0 ? matched : options.branches.filter((b) => b.company_code === "99")
  }, [options.branches, companyCode])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  const rowKey = (r: { yar: number; company_code: string; branch_code: string; doc_no: number }) =>
    `${r.yar}-${r.company_code}-${r.branch_code}-${r.doc_no}`

  const handleOpenCreate = useCallback(() => {
    setPageError(null)
    setPageMsg(null)
    setDraft(buildEmptyDraft(companyCode, branchCode))
    setExistingItems([])
    setIsEdit(false)
    setScreen("entry")
  }, [companyCode, branchCode])

  const loadDetailAndOpen = useCallback(
    async (
      row: { yar: number; company_code: string; branch_code: string; doc_no: number },
      mode: "view" | "edit" | "cancel"
    ) => {
      setPageError(null)
      try {
        const res = await fetch(
          `${RED_API_BASE}/rpm230c/returns/${row.yar}/${row.company_code}/${row.branch_code}/${row.doc_no}`
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          return setPageError(data.detail || "ไม่พบรายละเอียดใบคืนเงินทดรองจ่าย")
        }
        const d = data as ReturnDetail
        if (mode === "edit") {
          if (!d.is_editable || d.status_flag === "I") {
            return setPageError(d.lock_reason || "เอกสารนี้ถูกยกเลิกแล้ว ไม่สามารถแก้ไขได้")
          }
          setDraft({
            yar: d.yar,
            company_code: d.company_code,
            branch_code: d.branch_code,
            department: d.department || "01",
            doc_date: d.doc_date,
            doc_no: d.doc_no,
            doc_no_fmt: d.doc_no_fmt,
            year_mode: d.year_mode || "ge19",
            adv_year: d.adv_doc_yar ? String(d.adv_doc_yar) : "",
            adv_no: d.adv_doc_no_fmt || "",
          })
          setExistingItems(
            (d.items || []).map((it) => ({
              yar: it.adv_doc_yar ?? d.adv_doc_yar ?? d.yar,
              company_code: d.company_code,
              branch_code: d.branch_code,
              dcd: "423",
              adv_no: it.adv_doc_no ?? d.adv_doc_no ?? 0,
              adv_no_fmt: it.adv_doc_no_fmt ?? d.adv_doc_no_fmt ?? "",
              seq: it.adv_doc_seq ?? it.seq ?? 1,
              adv_date: d.adv_doc_date || "",
              adv_date_ymd: d.adv_doc_date_ymd || 0,
              adv_rec_yar: it.adv_rec_yar ?? 0,
              adv_rec_dcd: it.adv_rec_dcd || "120",
              adv_rec_no: it.adv_rec_no ?? 0,
              adv_rec_no_fmt: it.adv_rec_no_fmt || "",
              adv_rec_seq: 0,
              adv_rec_date: it.adv_rec_date || "",
              adv_rec_date_ymd: 0,
              year_mode: d.year_mode || "ge19",
              customer_code: it.customer_code || "",
              customer_name: it.customer_name || "",
              order_year: it.order_year ?? d.yar,
              order_no: Number(it.order_no || 0),
              order_no_fmt: it.order_no_fmt || String(it.order_no || ""),
              engine_no: it.engine_no || "",
              chassis_no: it.chassis_no || "",
              product_code: it.product_code || "",
              product_name: it.product_name || "",
              tax_inv_no: it.tax_inv_no || "",
              tax_inv_date: it.tax_inv_date || "",
              plate_prefix: it.plate_prefix || "",
              plate_no: it.plate_no ?? "",
              province_code: it.province_code || "01",
              province_name: it.province_name || "",
              red_plate: it.red_plate || "-",
              amount: Number(it.amount || 0),
              is_existing_in_voucher: true,
            }))
          )
          setIsEdit(true)
          setDetailData(null)
          setScreen("entry")
        } else {
          setDetailCancelMode(mode === "cancel")
          setDetailData(d)
        }
      } catch {
        setPageError("เกิดข้อผิดพลาดในการโหลดรายละเอียดเอกสาร")
      }
    },
    []
  )

  const handleOpenPrint = useCallback(
    async (row: { yar: number; company_code: string; branch_code: string; doc_no: number }) => {
      setPageError(null)
      try {
        const res = await fetch(
          `${RED_API_BASE}/rpm230c/returns/${row.yar}/${row.company_code}/${row.branch_code}/${row.doc_no}/print`
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          return setPageError(data.detail || "ไม่สามารถโหลดข้อมูลสำหรับพิมพ์เอกสารได้")
        }
        setPrintData(data as PrintReturnData)
        setOpenPrint(true)
      } catch {
        setPageError("เกิดข้อผิดพลาดในการโหลดข้อมูลพิมพ์เอกสาร")
      }
    },
    []
  )

  useEffect(() => {
    if (screen === "entry") {
      const onEntryKey = (e: KeyboardEvent) => {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setScreen("list")
        }
      }
      window.addEventListener("keydown", onEntryKey)
      return () => window.removeEventListener("keydown", onEntryKey)
    }
    if (detailData || openPrint) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/red-plates")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRow) loadDetailAndOpen(selectedRow, "edit")
        else fetchReturns()
      } else if (e.key === "F8") {
        if (selectedRow && selectedRow.status_flag !== "I") {
          e.preventDefault()
          handleOpenPrint(selectedRow)
        }
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        setSelectedRow(null)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [
    screen,
    detailData,
    openPrint,
    selectedRow,
    router,
    handleOpenCreate,
    loadDetailAndOpen,
    fetchReturns,
    handleOpenPrint,
  ])

  const handleExportExcel = useCallback(() => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: "คืนเงินทดรองป้ายแดง",
      reportTitle: "รายการบันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode,
        "ช่วงวันที่": `${dateFrom} ถึง ${dateTo}`,
        "ประเภทปี":
          yearModeFilter === "ge19"
            ? "ปี พ.ศ. 2562 เป็นต้นไป"
            : yearModeFilter === "le18"
            ? "ปี พ.ศ. 2561 ลงไป"
            : "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "สถานะ",
        "เลขที่ใบคืนทดรอง",
        "วันที่คืน",
        "อ้างอิงใบเบิก",
        "จำนวนคัน",
        "ทะเบียนป้ายแดง",
        "ยอดรวม",
        "ประเภท",
      ],
      rows: items.map((r, i) => [
        i + 1,
        r.status_flag === "I" ? "ยกเลิก" : "ปกติ",
        r.doc_no_fmt,
        r.doc_date,
        r.adv_doc_no_fmt || "-",
        r.item_count,
        r.plate_summary || "-",
        r.total_amount,
        r.year_mode === "ge19" ? "ปี 2562+ (มีใบลดหนี้)" : "ปี 2561 ลงไป",
      ]),
    })
  }, [items, companyCode, branchCode, dateFrom, dateTo, yearModeFilter])

  if (screen === "entry") {
    return (
      <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
        <Rpm230EntryView
          isEdit={isEdit}
          options={options}
          draft={draft}
          existingItems={existingItems}
          onChangeDraft={setDraft}
          onCancel={() => setScreen("list")}
          onSaved={(saved) => {
            setScreen("list")
            setPageMsg(saved.message)
            fetchReturns()
            handleOpenPrint(saved)
          }}
        />
      </div>
    )
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              รับคืนเงินทดรองจ่ายและคืนสถานะป้ายแดงเข้าคลัง พร้อมออกใบลดหนี้และใบเคลียร์เงินทดรอง
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท:</label>
              <select
                value={companyCode}
                onChange={(e) => {
                  setCompanyCode(e.target.value)
                  setBranchCode("ALL")
                }}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">ทั้งหมด</option>
                {options.companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา:</label>
              <select
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">ทั้งหมด</option>
                {filteredBranches.map((b) => (
                  <option key={`${b.company_code}-${b.code}`} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แผนก:</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">ทั้งหมด</option>
                {options.departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่คืน:</label>
              <div className="flex-1 min-w-[96px]">
                <AS400DatePicker value={dateFrom} onChange={setDateFrom} inputClassName="h-7" />
              </div>
              <span className="text-slate-400 shrink-0">ถึง</span>
              <div className="flex-1 min-w-[96px]">
                <AS400DatePicker value={dateTo} onChange={setDateTo} inputClassName="h-7" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภทปี:</label>
              <select
                value={yearModeFilter}
                onChange={(e) => setYearModeFilter(e.target.value as YearModeFilter)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="ge19">ปี พ.ศ. 2562 เป็นต้นไป</option>
                <option value="le18">ปี พ.ศ. 2561 ลงไป</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สถานะเอกสาร:</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="ACTIVE">ปกติ</option>
                <option value="CANCELLED">ยกเลิก</option>
              </select>
            </div>

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">การจัดการ:</label>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="EDITABLE">แก้ไขได้</option>
                <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
              </select>
            </div>

            <div className="md:col-span-4 relative min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขที่ใบคืน อ้างอิงใบเบิก ป้ายแดง ชื่อลูกค้า..."
                className="h-7 pl-8 text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
            </div>
          </div>
        </div>

        {pageError && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{pageError}</span>
          </div>
        )}
        {pageMsg && (
          <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{pageMsg}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-12 text-center text-xs font-semibold text-slate-700">#</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">สถานะ</TableHead>
                <TableHead className="w-32 text-center text-xs font-semibold text-slate-700">เลขที่ใบคืนทดรอง</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">วันที่คืน</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">อ้างอิงใบเบิก</TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold text-slate-700">จำนวนคัน</TableHead>
                <TableHead className="min-w-[160px] text-left text-xs font-semibold text-slate-700">ทะเบียนป้ายแดง</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-700">ยอดรวม</TableHead>
                <TableHead className="w-36 text-center text-xs font-semibold text-slate-700">ประเภท</TableHead>
                <TableHead className="w-44 text-center text-xs font-semibold text-slate-700">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดข้อมูลคืนเงินทดรองจ่าย...
                  </TableCell>
                </TableRow>
              ) : pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลใบคืนเงินทดรองจ่ายตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((row, idx) => {
                  const isSel = selectedRow && rowKey(selectedRow) === rowKey(row)
                  const isCancelled = row.status_flag === "I"
                  const isGe19 = row.year_mode === "ge19"
                  return (
                    <TableRow
                      key={rowKey(row)}
                      onClick={() => setSelectedRow(row)}
                      onDoubleClick={() => loadDetailAndOpen(row, "view")}
                      className={cn(
                        "cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 transition-colors",
                        isSel ? "bg-rose-50/90 dark:bg-rose-950/40 font-semibold" : "hover:bg-slate-50 dark:hover:bg-slate-800/60",
                        isCancelled && "bg-rose-50/40 dark:bg-rose-950/20 text-slate-500 dark:text-slate-400"
                      )}
                    >
                      <TableCell className="text-center font-mono text-slate-500">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[11px] font-semibold",
                            isCancelled
                              ? "bg-rose-50 text-rose-700 border-rose-300"
                              : "bg-emerald-50 text-emerald-700 border-emerald-300"
                          )}
                        >
                          {isCancelled ? "ยกเลิก" : "ปกติ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-slate-900 dark:text-slate-100">
                        {row.doc_no_fmt}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">{row.doc_date}</TableCell>
                      <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                        {row.adv_doc_no_fmt || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {fmtThaiInt(row.item_count)}
                      </TableCell>
                      <TableCell className="text-left font-mono font-bold text-rose-700 dark:text-rose-400">
                        {row.plate_summary || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        {fmtThaiMoney(row.total_amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px]",
                              isGe19
                                ? "bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-700"
                                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                            )}
                          >
                            {isGe19 ? "ปี 2562+ (มีใบลดหนี้)" : "ปี 2561 ลงไป"}
                          </Badge>
                          {!isCancelled && row.vat_posted && (
                            <span className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                              โอนยื่นภาษีขายแล้ว
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            title="ดูรายละเอียด"
                            className="h-6 px-2 text-[11px]"
                            onClick={() => loadDetailAndOpen(row, "view")}
                          >
                            <Eye className="w-3 h-3" />
                          </Button>
                          {row.is_editable && !isCancelled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="แก้ไขใบคืนทดรอง (F5)"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => loadDetailAndOpen(row, "edit")}
                            >
                              <Edit2 className="w-3 h-3" />
                            </Button>
                          )}
                          {!isCancelled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="พิมพ์ใบเคลียร์และใบลดหนี้ (F8)"
                              className="h-6 px-2 text-[11px] text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                              onClick={() => handleOpenPrint(row)}
                            >
                              <Printer className="w-3 h-3" />
                            </Button>
                          )}
                          {row.is_cancellable && !isCancelled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="ยกเลิกใบคืนทดรอง"
                              className="h-6 px-2 text-[11px] text-rose-700 border-rose-200 hover:bg-rose-50"
                              onClick={() => loadDetailAndOpen(row, "cancel")}
                            >
                              <Ban className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              ทั้งหมด <strong className="text-slate-900 dark:text-slate-100 font-mono">{fmtThaiInt(items.length)}</strong> รายการ
            </span>
            <span>
              ปี 2562+ <strong className="text-sky-700 dark:text-sky-400 font-mono">{fmtThaiInt(summary.ge19_count)}</strong>
            </span>
            <span>
              ปี 2561 ลงไป <strong className="text-slate-700 dark:text-slate-300 font-mono">{fmtThaiInt(summary.le18_count)}</strong>
            </span>
            <span>
              ยอดคืนทดรองรวม{" "}
              <strong className="text-rose-700 dark:text-rose-400 font-mono">{fmtThaiMoney(summary.total_amount)} บาท</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 w-6 p-0"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">
              หน้า {page} / {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 w-6 p-0"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            คลิกเลือกแถวแล้วกด F5 เพื่อแก้ไข · กด F8 เพื่อพิมพ์ใบเคลียร์/ใบลดหนี้ · กด F12 เพื่อยกเลิกการเลือก · ดับเบิลคลิกที่แถวเพื่อดูรายละเอียด
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              onClick={handleExportExcel}
              disabled={items.length === 0}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              ส่งออกตาราง
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
              onClick={handleOpenCreate}
            >
              <Plus className="w-3.5 h-3.5" />
              บันทึกคืนทดรองใหม่ (F1)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs px-3 gap-1 border-slate-300 text-slate-700"
              onClick={() => router.push("/red-plates")}
            >
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      <Rpm230DetailModal
        detail={detailData}
        initialCancelMode={detailCancelMode}
        onClose={() => {
          setDetailData(null)
          setDetailCancelMode(false)
        }}
        onEdit={(d) => loadDetailAndOpen(d, "edit")}
        onPrint={(d) => handleOpenPrint(d)}
        onCancelled={(msg) => {
          setDetailData(null)
          setDetailCancelMode(false)
          setPageMsg(msg)
          setSelectedRow(null)
          fetchReturns()
        }}
      />

      <Rpm230PrintModal
        open={openPrint}
        data={printData}
        onClose={() => {
          setOpenPrint(false)
          setPrintData(null)
        }}
      />
    </div>
  )
}
