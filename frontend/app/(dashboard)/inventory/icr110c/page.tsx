"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Printer,
  Square,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency, formatDocNo } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  BranchOption,
  DocTypeOption,
  Icr110VoucherDetail,
  Icr110VoucherItem,
  LookupOption,
  PRINT_FORM_LABELS,
  PrintFormType,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Icr110FilterBar } from "./Icr110FilterBar"
import { Icr110PrintModal } from "./Icr110PrintModal"

const PAGE_SIZE = 10

export default function Icr110PrintStockVouchersPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [allBranches, setAllBranches] = useState<BranchOption[]>([
    { code: "00", company_code: "99", name: "สำนักงานใหญ่" },
  ])
  const [docTypes, setDocTypes] = useState<DocTypeOption[]>([])

  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("ALL")
  const [docNoFrom, setDocNoFrom] = useState("")
  const [docNoTo, setDocNoTo] = useState("")
  const [dateFrom, setDateFrom] = useState<string>(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDmy())
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [formFilter, setFormFilter] = useState<"ALL" | PrintFormType>("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")

  const [items, setItems] = useState<Icr110VoucherItem[]>([])
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [totalQtySum, setTotalQtySum] = useState(0)
  const [loading, setLoading] = useState(false)
  const [listError, setListError] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIdx, setSelectedRowIdx] = useState(0)
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(new Set())

  const [printOpen, setPrintOpen] = useState(false)
  const [printVouchers, setPrintVouchers] = useState<Icr110VoucherDetail[]>([])
  const [loadingPrint, setLoadingPrint] = useState(false)

  const rowKey = (it: Icr110VoucherItem) =>
    `${it.company_code}|${it.branch_code}|${it.doc_code}|${it.doc_no}`

  const branchesForList = useMemo(() => {
    const map = new Map<string, BranchOption>()
    for (const b of allBranches) {
      if (!b.company_code || filterCompany === "ALL" || b.company_code === filterCompany) {
        if (!map.has(b.code)) map.set(b.code, b)
      }
    }
    return Array.from(map.values())
  }, [allBranches, filterCompany])

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 180)
    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const res = await fetch("/api/v1/inv/icr110/options")
        if (!res.ok) return
        const d = await res.json()
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches) && d.branches.length > 0) setAllBranches(d.branches)
        if (Array.isArray(d.doc_types) && d.doc_types.length > 0) setDocTypes(d.doc_types)
      } catch {
        // คงค่าเริ่มต้น
      }
    }
    loadOptions()
  }, [])

  const fetchVouchers = useCallback(async () => {
    setListError("")
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        company_code: filterCompany,
        branch_code: filterBranch,
        doc_code: filterDocCode,
        status_filter: statusFilter,
        form_filter: formFilter,
        limit: "500",
      })
      if (docNoFrom.trim()) qs.set("doc_no_from", docNoFrom.trim())
      if (docNoTo.trim()) qs.set("doc_no_to", docNoTo.trim())
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (debouncedQuery.trim()) qs.set("q", debouncedQuery.trim())

      const res = await fetch(`/api/v1/inv/icr110?${qs.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถโหลดรายการเอกสารสำหรับพิมพ์ได้")
      }
      const d = await res.json()
      setItems(Array.isArray(d.items) ? d.items : [])
      setTotalAmountSum(Number(d.total_amount) || 0)
      setTotalQtySum(Number(d.total_qty) || 0)
      setPage(1)
      setSelectedRowIdx(0)
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [
    filterCompany,
    filterBranch,
    filterDocCode,
    docNoFrom,
    docNoTo,
    dateFrom,
    dateTo,
    statusFilter,
    formFilter,
    debouncedQuery,
  ])

  useEffect(() => {
    fetchVouchers()
  }, [fetchVouchers])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedItems = useMemo(
    () => items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [items, safePage]
  )
  const selectedItem = pagedItems[selectedRowIdx] || pagedItems[0] || null

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const handleOpenSinglePrint = useCallback(async (it: Icr110VoucherItem) => {
    setListError("")
    setLoadingPrint(true)
    try {
      const qs = new URLSearchParams({
        company_code: it.company_code || "99",
        branch_code: it.branch_code || "00",
      })
      if (it.print_form) qs.set("form_type", it.print_form)
      const res = await fetch(
        `/api/v1/inv/icr110/${encodeURIComponent(it.doc_code)}/${it.doc_no}?${qs.toString()}`
      )
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถดึงข้อมูลแบบฟอร์มเอกสารได้")
      }
      const d: Icr110VoucherDetail = await res.json()
      setPrintVouchers([d])
      setPrintOpen(true)
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการเปิดตัวอย่างพิมพ์")
    } finally {
      setLoadingPrint(false)
    }
  }, [])

  const handleOpenBatchPrint = useCallback(async () => {
    const selected = items.filter((it) => checkedKeys.has(rowKey(it)))
    if (selected.length === 0) {
      if (selectedItem) await handleOpenSinglePrint(selectedItem)
      return
    }
    setListError("")
    setLoadingPrint(true)
    try {
      const res = await fetch(`/api/v1/inv/icr110/batch-vouchers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vouchers: selected.map((it) => ({
            doc_code: it.doc_code,
            doc_no: it.doc_no,
            company_code: it.company_code,
            branch_code: it.branch_code,
            form_type: it.print_form,
          })),
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถดึงข้อมูลชุดเอกสารสำหรับพิมพ์ได้")
      }
      const d = await res.json()
      const list = Array.isArray(d.vouchers) ? d.vouchers : []
      if (list.length === 0) throw new Error("ไม่พบรายละเอียดเอกสารที่เลือก")
      setPrintVouchers(list)
      setPrintOpen(true)
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการพิมพ์ชุดเอกสาร")
    } finally {
      setLoadingPrint(false)
    }
  }, [items, checkedKeys, selectedItem, handleOpenSinglePrint])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "พิมพ์แบบฟอร์มสินค้าคงคลัง",
      reportTitle: "รายการเอกสารรับ เบิก โอนสินค้าคงคลัง",
      params: {
        ช่วงวันที่: `${dateFrom || "-"} ถึง ${dateTo || "-"}`,
        สถานะเอกสาร: statusFilter === "ALL" ? "ทั้งหมด" : statusFilter === "A" ? "ปกติ" : "ยกเลิก",
      },
      headers: [
        "ลำดับ", "สถานะ", "ประเภทเอกสาร", "เลขที่เอกสาร", "วันที่เอกสาร",
        "คลังต้นทาง", "คลังปลายทาง", "รหัสสินค้า", "เลขตัวถัง", "แบบฟอร์ม", "จำนวน", "มูลค่ารวม (บาท)", "หมายเหตุ",
      ],
      rows: items.map((d, i) => [
        i + 1,
        d.status === "I" ? "ยกเลิก" : "ปกติ",
        d.doc_code_name,
        formatDocNo(d.doc_no),
        d.doc_date_formatted,
        d.from_wh_display || d.from_wh,
        d.to_wh_display || d.to_wh,
        d.items_summary || "-",
        d.serials_summary || "-",
        d.print_form ? PRINT_FORM_LABELS[d.print_form] : "-",
        d.total_qty,
        d.total_amount,
        d.description || d.ref_doc || "-",
      ]),
    })
  }, [items, dateFrom, dateTo, statusFilter])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (printOpen) {
        if (e.key === "Escape" || e.key === "F3" || e.key === "F12") {
          e.preventDefault()
          setPrintOpen(false)
        }
        return
      }
      if (e.key === "F3") {
        e.preventDefault()
        handleExitProgram()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchVouchers()
      } else if (e.key === "F8") {
        e.preventDefault()
        handleOpenBatchPrint()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [printOpen, handleExitProgram, fetchVouchers, handleOpenBatchPrint])

  const allOnPageChecked = pagedItems.length > 0 && pagedItems.every((it) => checkedKeys.has(rowKey(it)))
  const toggleAllOnPage = () => {
    setCheckedKeys((prev) => {
      const next = new Set(prev)
      if (allOnPageChecked) pagedItems.forEach((it) => next.delete(rowKey(it)))
      else pagedItems.forEach((it) => next.add(rowKey(it)))
      return next
    })
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="border-b bg-card px-4 py-2 shrink-0 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
            <Printer className="w-4 h-4 text-blue-600" />
          </div>
          <h1 className="text-sm font-bold text-foreground truncate">พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า</h1>
        </div>
        <div className="text-[11px] text-muted-foreground shrink-0 hidden sm:block">
          ทั้งหมด <span className="font-mono font-bold text-foreground">{items.length}</span> ฉบับ •{" "}
          <span className="font-mono font-bold text-foreground">{totalQtySum.toLocaleString("th-TH")}</span> หน่วย • มูลค่ารวม{" "}
          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totalAmountSum)}
          </span>{" "}
          บาท
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
        <Icr110FilterBar
          companies={companies}
          branches={branchesForList}
          docTypes={docTypes}
          filterCompany={filterCompany}
          onFilterCompanyChange={setFilterCompany}
          filterBranch={filterBranch}
          onFilterBranchChange={setFilterBranch}
          filterDocCode={filterDocCode}
          onFilterDocCodeChange={setFilterDocCode}
          docNoFrom={docNoFrom}
          onDocNoFromChange={setDocNoFrom}
          docNoTo={docNoTo}
          onDocNoToChange={setDocNoTo}
          dateFrom={dateFrom}
          onDateFromChange={setDateFrom}
          dateTo={dateTo}
          onDateToChange={setDateTo}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          formFilter={formFilter}
          onFormFilterChange={setFormFilter}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onShowAllDates={() => {
            setDateFrom("")
            setDateTo("")
          }}
          onResetDefaults={() => {
            setFilterCompany("99")
            setFilterBranch("ALL")
            setFilterDocCode("ALL")
            setDocNoFrom("")
            setDocNoTo("")
            setDateFrom(getCurrentMonthStartDmy())
            setDateTo(getTodayDmy())
            setStatusFilter("ALL")
            setFormFilter("ALL")
            setSearchQuery("")
            setListError("")
          }}
          listError={listError}
        />

        <div className="flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden">
          <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
            <Table className="w-full text-xs">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b shadow-xs">
                <TableRow className="text-[11px]">
                  <TableHead className="w-10 text-center">
                    <button type="button" onClick={toggleAllOnPage} className="inline-flex items-center cursor-pointer">
                      {allOnPageChecked ? <CheckSquare className="w-4 h-4 text-blue-600" /> : <Square className="w-4 h-4 text-muted-foreground" />}
                    </button>
                  </TableHead>
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="w-40 font-bold">ประเภทเอกสาร</TableHead>
                  <TableHead className="w-24 font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 font-bold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-36 font-bold">เส้นทางคลัง</TableHead>
                  <TableHead className="font-bold">สินค้า / เลขตัวถัง</TableHead>
                  <TableHead className="w-36 font-bold">แบบฟอร์ม</TableHead>
                  <TableHead className="w-28 text-right font-bold">จำนวนเงิน (บาท)</TableHead>
                  <TableHead className="w-20 text-center font-bold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={11} className="text-center py-10 text-muted-foreground">กำลังโหลดข้อมูล...</TableCell></TableRow>
                ) : pagedItems.length === 0 ? (
                  <TableRow><TableCell colSpan={11} className="text-center py-10 text-muted-foreground">ไม่พบรายการเอกสารในช่วงเงื่อนไขที่เลือก</TableCell></TableRow>
                ) : (
                  pagedItems.map((it, idx) => {
                    const k = rowKey(it)
                    const checked = checkedKeys.has(k)
                    const isCancelled = it.status === "I"
                    return (
                      <TableRow
                        key={k}
                        onClick={() => setSelectedRowIdx(idx)}
                        onDoubleClick={() => handleOpenSinglePrint(it)}
                        title="ดับเบิลคลิกเพื่อเปิดตัวอย่างก่อนพิมพ์"
                        className={cn(
                          "cursor-pointer border-b transition-colors",
                          idx === selectedRowIdx ? "bg-blue-50/80 dark:bg-blue-950/30" : "hover:bg-muted/40",
                          isCancelled && "opacity-75"
                        )}
                      >
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setCheckedKeys((prev) => {
                              const next = new Set(prev)
                              if (next.has(k)) next.delete(k)
                              else next.add(k)
                              return next
                            })}
                            className="inline-flex items-center cursor-pointer"
                          >
                            {checked ? <CheckSquare className="w-4 h-4 text-blue-600" /> : <Square className="w-4 h-4 text-muted-foreground" />}
                          </button>
                        </TableCell>
                        <TableCell className="text-center font-mono text-muted-foreground">{(safePage - 1) * PAGE_SIZE + idx + 1}</TableCell>
                        <TableCell className="text-center">
                          {isCancelled ? (
                            <Badge className="bg-rose-50 text-rose-700 border-rose-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">ยกเลิก</Badge>
                          ) : (
                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">ปกติ</Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-medium truncate max-w-[160px]">{it.doc_code_name}</TableCell>
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{formatDocNo(it.doc_no)}</TableCell>
                        <TableCell className="font-mono">{it.doc_date_formatted}</TableCell>
                        <TableCell className="font-mono text-[11px]">
                          {it.from_wh || "-"} {it.to_wh ? `→ ${it.to_wh}` : ""}
                        </TableCell>
                        <TableCell>
                          <div className="font-mono font-semibold truncate max-w-[240px]">{it.serials_summary || it.items_summary || "-"}</div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[240px]">{it.description || it.ref_doc || "-"}</div>
                        </TableCell>
                        <TableCell className="text-[11px] text-slate-700 dark:text-slate-300">
                          {it.print_form ? PRINT_FORM_LABELS[it.print_form] : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">{formatCurrency(it.total_amount)}</TableCell>
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={loadingPrint}
                            onClick={() => handleOpenSinglePrint(it)}
                            className="h-6 px-2 text-[11px] text-emerald-700 border-emerald-200 hover:bg-emerald-50 gap-1"
                          >
                            <Printer className="w-3 h-3" /> พิมพ์
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <div className="shrink-0 px-4 py-1.5 border-t bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between text-xs">
            <div className="text-muted-foreground">
              ทั้งหมด <span className="font-semibold text-foreground">{items.length}</span> ฉบับ (หน้าละ {PAGE_SIZE} แถว) · เลือกแล้ว{" "}
              <span className="font-semibold text-blue-700">{checkedKeys.size}</span> ฉบับ
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground mr-1">หน้า <span className="font-semibold text-foreground">{safePage}</span> / {totalPages}</span>
              <Button type="button" variant="outline" size="sm" disabled={safePage <= 1} onClick={() => { setPage((p) => Math.max(1, p - 1)); setSelectedRowIdx(0) }} className="h-6 w-6 p-0">
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={safePage >= totalPages} onClick={() => { setPage((p) => Math.min(totalPages, p + 1)); setSelectedRowIdx(0) }} className="h-6 w-6 p-0">
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            disabled={loadingPrint || (checkedKeys.size === 0 && !selectedItem)}
            onClick={handleOpenBatchPrint}
            className="h-7 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5 shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            {checkedKeys.size > 0 ? `พิมพ์เอกสารที่เลือก (${checkedKeys.size}) (F8)` : "พิมพ์เอกสาร (F8)"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={toggleAllOnPage} className="h-7 px-3 text-xs gap-1.5 shrink-0">
            <CheckSquare className="w-3.5 h-3.5" />
            {allOnPageChecked ? "ยกเลิกเลือกหน้านี้" : "เลือกทั้งหมดในหน้านี้"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} className="h-7 px-3 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50 gap-1.5 shrink-0">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            ส่งออก Excel
          </Button>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={handleExitProgram} className="h-7 px-3 text-xs gap-1.5 shrink-0">
          <ArrowLeft className="w-3.5 h-3.5" />
          ออก (F3)
        </Button>
      </div>

      <Icr110PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        vouchers={printVouchers}
        onPrintedDone={fetchVouchers}
      />
    </div>
  )
}
