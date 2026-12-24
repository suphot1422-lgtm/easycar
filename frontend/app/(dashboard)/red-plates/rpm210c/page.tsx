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
  Receipt,
  RefreshCw,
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
import { Rpm210DetailModal } from "./Rpm210DetailModal"
import { Rpm210GlStep } from "./Rpm210GlStep"
import { Rpm210HeaderCard } from "./Rpm210HeaderCard"
import { Rpm210PlateStep } from "./Rpm210PlateStep"
import { Rpm210PrintModal } from "./Rpm210PrintModal"
import {
  HeaderDraftState,
  PAYMENT_METHODS,
  PrintPayload,
  ReceiptDetail,
  ReceiptGlLine,
  ReceiptListItem,
  ReceiptListSummary,
  ReceiptPlateLine,
  Rpm210LookupOptions,
  TaxLinkDraft,
} from "./types"

const PAGE_SIZE = 10

function buildEmptyHeader(companyCode: string, branchCode: string): HeaderDraftState {
  const today = getTodayDmy()
  const parts = today.split("/")
  const mm = parts[1] || String(new Date().getMonth() + 1).padStart(2, "0")
  const yy = parts[2] || String(new Date().getFullYear()).slice(-2)
  return {
    company_code: companyCode !== "ALL" ? companyCode : "99",
    branch_code: branchCode !== "ALL" ? branchCode : "00",
    period_mm: mm,
    period_yy: yy,
    doc_no: 0,
    doc_no_fmt: "",
    receipt_date: today,
    order_year: yy,
    order_no: "",
    order_date: "",
    customer_code: "",
    customer_name: "",
    customer_short_name: "",
    customer_address: "",
    customer_phone: "",
    customer_tax_id: "",
    salesman_code: "",
    salesman_name: "",
    chassis_no: "",
    engine_no: "",
    product_name: "",
    brand_name: "",
    color_name: "",
    payment_method: "1",
    amount_str: "3000.00",
    bank_code: "",
    bank_name: "",
    pay_in_type: "",
    cheque_no: "",
    cheque_date: "",
    remark: "",
  }
}

export default function RPM210CPage() {
  const router = useRouter()
  const [options, setOptions] = useState<Rpm210LookupOptions>({
    companies: [
      { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
      { code: "88", name: "บัญชีผู้บริหาร" },
    ],
    branches: [],
    provinces: [],
    departments: [],
    banks: [],
  })

  const [screen, setScreen] = useState<"list" | "entry">("list")
  const [entryStep, setEntryStep] = useState<1 | 2 | 3>(1)
  const [isEdit, setIsEdit] = useState(false)
  const [editYar, setEditYar] = useState<number | undefined>(undefined)

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [departmentFilter, setDepartmentFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionFilter, setActionFilter] = useState("ALL")
  const [paymentFilter, setPaymentFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<ReceiptListItem[]>([])
  const [summary, setSummary] = useState<ReceiptListSummary>({
    total_count: 0,
    active_count: 0,
    cancelled_count: 0,
    editable_count: 0,
    total_amount: 0,
    active_amount: 0,
  })
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageMsg, setPageMsg] = useState<string | null>(null)
  const [selectedRow, setSelectedRow] = useState<ReceiptListItem | null>(null)

  const [headerDraft, setHeaderDraft] = useState<HeaderDraftState>(() =>
    buildEmptyHeader("99", "00")
  )
  const [originalPlates, setOriginalPlates] = useState<ReceiptPlateLine[]>([])
  const [allocPlates, setAllocPlates] = useState<ReceiptPlateLine[]>([])
  const [glLines, setGlLines] = useState<ReceiptGlLine[]>([])
  const [editTaxLink, setEditTaxLink] = useState<TaxLinkDraft | null>(null)

  const [detailData, setDetailData] = useState<ReceiptDetail | null>(null)
  const [detailCancelMode, setDetailCancelMode] = useState(false)
  const [printData, setPrintData] = useState<PrintPayload | null>(null)
  const [openPrint, setOpenPrint] = useState(false)

  useEffect(() => {
    fetch(`${RED_API_BASE}/lookup/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setOptions({
            companies: d.companies || [],
            branches: d.branches || [],
            provinces: d.provinces || [],
            departments: d.departments || [],
            banks: d.banks || [],
          })
        }
      })
      .catch(() => {})
  }, [])

  const fetchReceipts = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        date_from: dateFrom,
        date_to: dateTo,
        status_filter: statusFilter,
        action_filter: actionFilter,
        payment_method: paymentFilter,
        limit: "500",
        offset: "0",
      })
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${RED_API_BASE}/rpm210c/receipts?${qs.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถโหลดรายการใบรับเงินมัดจำป้ายแดงได้")
      setItems(data.items || [])
      if (data.summary) setSummary(data.summary)
      setPage(1)
    } catch (e: unknown) {
      setPageError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, dateFrom, dateTo, statusFilter, actionFilter, paymentFilter, search])

  useEffect(() => {
    if (screen === "list") {
      const t = setTimeout(fetchReceipts, 150)
      return () => clearTimeout(t)
    }
  }, [screen, fetchReceipts])

  const filteredBranches = useMemo(() => {
    if (companyCode === "ALL") return options.branches
    const matched = options.branches.filter((b) => b.company_code === companyCode)
    return matched.length > 0 ? matched : options.branches.filter((b) => b.company_code === "99")
  }, [options.branches, companyCode])

  const filteredItems = useMemo(() => {
    if (departmentFilter === "ALL") return items
    return items.filter((r) => (r.department || "01") === departmentFilter)
  }, [items, departmentFilter])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => filteredItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredItems, page]
  )

  const rowKey = (r: { yar: number; company_code: string; branch_code: string; doc_no: number }) =>
    `${r.yar}-${r.company_code}-${r.branch_code}-${r.doc_no}`

  const handleOpenCreate = useCallback(() => {
    setPageError(null)
    setPageMsg(null)
    const empty = buildEmptyHeader(companyCode, branchCode)
    const bankMatch = options.banks.find((b) => b.code.toUpperCase() === "SSR")
    if (bankMatch) {
      empty.bank_code = bankMatch.code
      empty.bank_name = bankMatch.name
    }
    setHeaderDraft(empty)
    setOriginalPlates([])
    setAllocPlates([])
    setGlLines([])
    setEditTaxLink(null)
    setIsEdit(false)
    setEditYar(undefined)
    setEntryStep(1)
    setScreen("entry")
  }, [companyCode, branchCode, options.banks])

  const loadDetailAndOpen = useCallback(
    async (
      row: { yar: number; company_code: string; branch_code: string; doc_no: number },
      mode: "view" | "edit" | "cancel"
    ) => {
      setPageError(null)
      try {
        const res = await fetch(
          `${RED_API_BASE}/rpm210c/receipts/${row.yar}/${row.company_code}/${row.branch_code}/${row.doc_no}`
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          return setPageError(data.detail || "ไม่พบรายละเอียดใบรับเงินมัดจำ")
        }
        const d = data as ReceiptDetail
        if (mode === "edit") {
          if (!d.is_editable || d.status_flag === "I") {
            return setPageError(d.lock_reason || "เอกสารนี้ไม่สามารถแก้ไขได้")
          }
          setHeaderDraft({
            company_code: d.company_code,
            branch_code: d.branch_code,
            period_mm: String(d.period_mm || 1).padStart(2, "0"),
            period_yy: String(d.period_yy || d.yar).padStart(2, "0"),
            doc_no: d.doc_no,
            doc_no_fmt: d.doc_no_fmt,
            receipt_date: d.receipt_date,
            order_year: String(d.order_year || d.yar).padStart(2, "0"),
            order_no: String(d.order_no || "").padStart(6, "0"),
            order_date: d.order_date || "",
            customer_code: d.customer_code,
            customer_name: d.customer_name,
            customer_short_name: d.customer_short_name || d.customer_name,
            customer_address: d.customer_address || "",
            customer_phone: d.customer_phone || "",
            customer_tax_id: d.customer_tax_id || "",
            salesman_code: String(d.salesman_code || ""),
            salesman_name: d.salesman_name || "",
            chassis_no: d.chassis_no || "",
            engine_no: d.engine_no || "",
            product_name: d.product_name || "",
            brand_name: d.brand_name || "",
            color_name: d.color_name || "",
            payment_method: (d.payment_method as "1" | "2" | "3" | "4") || "1",
            amount_str: Number(d.amount || 0).toFixed(2),
            bank_code: d.bank_code || "",
            bank_name: d.bank_name || "",
            pay_in_type: (d.pay_in_type as "L" | "U" | "") || "",
            cheque_no: d.cheque_no || "",
            cheque_date: d.cheque_date || "",
            remark: d.remark || "",
          })
          setOriginalPlates(d.plates || [])
          setAllocPlates(d.plates || [])
          setGlLines(d.gl_lines || [])
          setEditTaxLink(d.tax_link_item || null)
          setIsEdit(true)
          setEditYar(d.yar)
          setEntryStep(1)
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

  const handlePrintReceipt = useCallback(
    async (
      row: { yar: number; company_code: string; branch_code: string; doc_no: number },
      reprint: boolean
    ) => {
      setPageError(null)
      try {
        const res = await fetch(
          `${RED_API_BASE}/rpm210c/receipts/${row.yar}/${row.company_code}/${row.branch_code}/${row.doc_no}/print?reprint=${reprint}`
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          return setPageError(data.detail || "ไม่สามารถโหลดข้อมูลสำหรับพิมพ์เอกสารได้")
        }
        setPrintData(data as PrintPayload)
        setOpenPrint(true)
      } catch {
        setPageError("เกิดข้อผิดพลาดในการโหลดข้อมูลพิมพ์เอกสาร")
      }
    },
    []
  )

  useEffect(() => {
    if (screen !== "list" || detailData || openPrint) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/red-plates")
      } else if (e.key === "F4") {
        if (selectedRow && selectedRow.is_cancellable && selectedRow.status_flag !== "I") {
          e.preventDefault()
          loadDetailAndOpen(selectedRow, "cancel")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRow) loadDetailAndOpen(selectedRow, "edit")
        else fetchReceipts()
      } else if (e.key === "F8") {
        if (selectedRow) {
          e.preventDefault()
          handlePrintReceipt(selectedRow, true)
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
    fetchReceipts,
    handlePrintReceipt,
  ])

  const handleExportExcel = useCallback(() => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: "รับเงินมัดจำป้ายแดง",
      reportTitle: "รายการบันทึก/แก้ไข รับเงินมัดจำป้ายแดง",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode,
        "ช่วงวันที่": `${dateFrom} ถึง ${dateTo}`,
      },
      headers: [
        "ลำดับ",
        "สถานะ",
        "เลขที่ใบรับเงิน",
        "วันที่รับเงิน",
        "เลขที่ใบจอง",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "แบบการจ่าย",
        "ทะเบียนป้ายแดง",
        "จำนวนเงิน",
      ],
      rows: items.map((r, i) => [
        i + 1,
        r.status_flag === "I" ? "ยกเลิก" : "ปกติ",
        r.doc_no_fmt,
        r.receipt_date,
        r.order_no_fmt || r.order_no || "-",
        r.customer_code,
        r.customer_name,
        r.payment_method_label,
        r.plates_summary || "-",
        r.amount,
      ]),
    })
  }, [items, companyCode, branchCode, dateFrom, dateTo])

  if (screen === "entry") {
    return (
      <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
        <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-rose-50 text-rose-700">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 leading-tight">
                {isEdit ? "แก้ไขใบรับเงินมัดจำป้ายแดง" : "บันทึกใบรับเงินมัดจำป้ายแดงใหม่"}
              </h1>
              <p className="text-[11px] text-slate-500">
                กรอกข้อมูลหัวเอกสาร จัดสรรทะเบียนป้ายแดงเข้าใบคำขอ และตรวจสอบการลงบัญชีแยกประเภท
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {[
              { n: 1, label: "1. หัวเอกสาร" },
              { n: 2, label: "2. จัดสรรป้ายแดง" },
              { n: 3, label: "3. ลงบัญชีและยืนยัน" },
            ].map((s) => (
              <div
                key={s.n}
                className={cn(
                  "px-2.5 py-1 rounded-full font-semibold border text-[11px]",
                  entryStep === s.n
                    ? "bg-rose-700 text-white border-rose-700"
                    : entryStep > s.n
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                    : "bg-slate-100 text-slate-500 border-slate-200"
                )}
              >
                {s.label}
              </div>
            ))}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
          {entryStep === 1 && (
            <Rpm210HeaderCard
              isEdit={isEdit}
              options={options}
              draft={headerDraft}
              onChange={setHeaderDraft}
              onCancel={() => setScreen("list")}
              onNext={() => setEntryStep(2)}
            />
          )}

          {entryStep === 2 && (
            <Rpm210PlateStep
              isEdit={isEdit}
              options={options}
              header={headerDraft}
              originalPlates={originalPlates}
              plates={allocPlates}
              onChangePlates={setAllocPlates}
              onBack={() => setEntryStep(1)}
              onProceedGl={(lines) => {
                setGlLines(lines)
                setEntryStep(3)
              }}
            />
          )}

          {entryStep === 3 && (
            <Rpm210GlStep
              isEdit={isEdit}
              editYar={editYar}
              header={headerDraft}
              plates={allocPlates}
              glLines={glLines}
              initialTaxLink={editTaxLink}
              onChangeGl={setGlLines}
              onBack={() => setEntryStep(2)}
              onSaved={(saved) => {
                setScreen("list")
                setPageMsg(saved.message)
                fetchReceipts()
                handlePrintReceipt(saved, false)
              }}
            />
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-rose-50 text-rose-700">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">
              บันทึก/แก้ไข รับเงินมัดจำป้ายแดง
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              รับเงินมัดจำป้ายแดงจากใบคำขอซื้อรถยนต์ จัดสรรป้ายแดง ตรวจสอบลงบัญชี พิมพ์ใบรับเงิน และยกเลิกเอกสาร
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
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

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แผนก:</label>
              <select
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value)
                  setPage(1)
                }}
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

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แบบการจ่าย:</label>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">ทั้งหมด</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
            <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ช่วงวันที่:</label>
              <div className="flex-1 min-w-[100px]">
                <AS400DatePicker value={dateFrom} onChange={setDateFrom} inputClassName="h-7" />
              </div>
              <span className="text-slate-400 shrink-0">ถึง</span>
              <div className="flex-1 min-w-[100px]">
                <AS400DatePicker value={dateTo} onChange={setDateTo} inputClassName="h-7" />
              </div>
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สถานะเอกสาร:</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="A">ปกติ</option>
                <option value="I">ยกเลิก</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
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
                placeholder="ค้นหาเลขที่ใบรับเงิน ใบจอง ชื่อลูกค้า หรือป้ายแดง..."
                className="h-7 pl-8 text-xs bg-white border-slate-300"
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
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-12 text-center text-xs font-semibold text-slate-700">#</TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold text-slate-700">สถานะ</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">เลขที่ใบรับเงิน</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">วันที่รับเงิน</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">เลขที่ใบจอง</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">รหัสลูกค้า</TableHead>
                <TableHead className="min-w-[160px] text-xs font-semibold text-slate-700">ชื่อลูกค้า</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">แบบการจ่าย</TableHead>
                <TableHead className="w-32 text-center text-xs font-semibold text-slate-700">ทะเบียนป้ายแดง</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-700">จำนวนเงิน</TableHead>
                <TableHead className="w-44 text-center text-xs font-semibold text-slate-700">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดข้อมูลใบรับเงินมัดจำป้ายแดง...
                  </TableCell>
                </TableRow>
              ) : pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลใบรับเงินมัดจำป้ายแดงตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((row, idx) => {
                  const isSel = selectedRow && rowKey(selectedRow) === rowKey(row)
                  const isCancelled = row.status_flag === "I"
                  return (
                    <TableRow
                      key={rowKey(row)}
                      onClick={() => setSelectedRow(row)}
                      onDoubleClick={() => loadDetailAndOpen(row, "view")}
                      className={cn(
                        "cursor-pointer text-xs border-b border-slate-100 transition-colors",
                        isSel ? "bg-rose-50/90 font-semibold" : "hover:bg-slate-50",
                        isCancelled && "bg-rose-50/40 text-slate-500"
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
                      <TableCell className="text-center font-mono font-bold text-slate-900">
                        {row.doc_no_fmt}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700">
                        {row.receipt_date}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700">
                        {row.order_no_fmt || row.order_no || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700">
                        {row.customer_code}
                      </TableCell>
                      <TableCell className="text-slate-800">{row.customer_name || "-"}</TableCell>
                      <TableCell className="text-center text-slate-700">
                        {row.payment_method_label}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-rose-700">
                        {row.plates_summary || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900">
                        {fmtThaiMoney(row.amount)}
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
                              title="แก้ไขใบรับเงิน"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => loadDetailAndOpen(row, "edit")}
                            >
                              <Edit2 className="w-3 h-3" />
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            title="พิมพ์เอกสาร (F8)"
                            className="h-6 px-2 text-[11px] text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                            onClick={() => handlePrintReceipt(row, true)}
                          >
                            <Printer className="w-3 h-3" />
                          </Button>
                          {row.is_cancellable && !isCancelled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="ยกเลิกใบรับเงิน"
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

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              ทั้งหมด <strong className="text-slate-900 font-mono">{fmtThaiInt(filteredItems.length)}</strong> รายการ
            </span>
            <span>
              ปกติ <strong className="text-emerald-700 font-mono">{fmtThaiInt(summary.active_count)}</strong>
            </span>
            <span>
              ยกเลิก <strong className="text-rose-700 font-mono">{fmtThaiInt(summary.cancelled_count)}</strong>
            </span>
            <span>
              ยอดรับเงินปกติ{" "}
              <strong className="text-rose-700 font-mono">฿{fmtThaiMoney(summary.active_amount)}</strong>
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <div className="text-[11px] text-slate-500">
            คลิกเลือกแถวแล้วกด F4 ยกเลิก · F5 แก้ไข · F8 พิมพ์ซ้ำ · ดับเบิลคลิกที่แถวเพื่อดูรายละเอียด
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-slate-300 text-slate-700"
              onClick={fetchReceipts}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              รีเฟรช
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-slate-300 text-slate-700"
              disabled={!selectedRow}
              onClick={() => selectedRow && loadDetailAndOpen(selectedRow, "view")}
            >
              <Eye className="w-3.5 h-3.5" />
              ดูรายละเอียด
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-slate-300 text-slate-700"
              disabled={!selectedRow || !selectedRow.is_editable || selectedRow.status_flag === "I"}
              onClick={() => selectedRow && loadDetailAndOpen(selectedRow, "edit")}
            >
              <Edit2 className="w-3.5 h-3.5" />
              แก้ไข (F5)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-slate-300 text-slate-700"
              disabled={!selectedRow}
              onClick={() => selectedRow && handlePrintReceipt(selectedRow, true)}
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ซ้ำ (F8)
            </Button>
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
              เพิ่มใบรับเงินใหม่ (F1)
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

      <Rpm210DetailModal
        detail={detailData}
        initialCancelMode={detailCancelMode}
        onClose={() => {
          setDetailData(null)
          setDetailCancelMode(false)
        }}
        onEdit={(d) => loadDetailAndOpen(d, "edit")}
        onPrint={(d) => handlePrintReceipt(d, true)}
        onCancelled={(msg, cancelPrint) => {
          setDetailData(null)
          setDetailCancelMode(false)
          setPageMsg(msg)
          setSelectedRow(null)
          fetchReceipts()
          if (cancelPrint) {
            setPrintData(cancelPrint)
            setOpenPrint(true)
          }
        }}
      />

      <Rpm210PrintModal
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
