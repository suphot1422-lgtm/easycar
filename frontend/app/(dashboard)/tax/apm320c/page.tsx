"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  LogOut,
  RefreshCw,
  RotateCcw,
} from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import { Apm320HeaderCard } from "./Apm320HeaderCard"
import {
  Apm320ConfirmModal,
  Apm320DetailModal,
  Apm320LookupModal,
} from "./Apm320Modals"
import type { Apm320Meta, Apm320Mode, Apm320Record, LookupKind } from "./types"

const PAGE_SIZE = 10

function getCurrentMonthYy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear() % 100).padStart(2, "0")
  return `${mm}/${yy}`
}

export default function APM320CPage() {
  const router = useRouter()

  const [meta, setMeta] = useState<Apm320Meta | null>(null)
  const [mode, setMode] = useState<Apm320Mode>("SELECT")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [deptCode, setDeptCode] = useState("ALL")
  const [startDate, setStartDate] = useState("")
  const [month, setMonth] = useState(getCurrentMonthYy)
  const [vatPctOpt, setVatPctOpt] = useState("2")
  const [period, setPeriod] = useState<number>(0)
  const [search, setSearch] = useState("")

  const [records, setRecords] = useState<Apm320Record[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null)

  const [formError, setFormError] = useState("")
  const [errorField, setErrorField] = useState("")
  const [successMessage, setSuccessMessage] = useState("")

  const [lookupKind, setLookupKind] = useState<LookupKind | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [detailRecord, setDetailRecord] = useState<Apm320Record | null>(null)

  useEffect(() => {
    let active = true
    fetch(`/api/v1/tax/apm320c/meta?company_code=${encodeURIComponent(companyCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: Apm320Meta | null) => {
        if (!active || !json) return
        setMeta(json)
        if (json.branches?.length && !json.branches.some((b) => b.code === branchCode)) {
          setBranchCode(json.branches[0].code)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [companyCode])

  const fetchRecords = useCallback(async () => {
    const cleanMonth = month.trim()
    if (!cleanMonth) {
      setRecords([])
      setSelectedKeys(new Set())
      setLoading(false)
      setFormError("กรุณาระบุเดือนภาษี (รูปแบบ MM/YY)")
      setErrorField("month")
      return
    }

    setLoading(true)
    setFormError("")
    setErrorField("")
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        dept_code: deptCode,
        month: cleanMonth,
        period: String(period),
        vat_pct_opt: vatPctOpt,
        mode,
      })
      if (startDate.trim()) {
        qs.set("start_date", startDate.trim())
      }
      const res = await fetch(`/api/v1/tax/apm320c/records?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const detail = json?.detail || {}
        setFormError(detail.message || "ไม่สามารถโหลดข้อมูลใบกำกับภาษีซื้อได้")
        setErrorField(detail.field || "month")
        setRecords([])
        setSelectedKeys(new Set())
        return
      }
      setRecords(json.items || [])
      setSelectedKeys(new Set())
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
      setRecords([])
      setSelectedKeys(new Set())
    } finally {
      setLoading(false)
    }
  }, [branchCode, companyCode, deptCode, mode, month, period, startDate, vatPctOpt])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRecords()
    }, 180)
    return () => clearTimeout(timer)
  }, [fetchRecords])

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return records
    return records.filter(
      (r) =>
        r.tax_invoice_no.toLowerCase().includes(q) ||
        r.vendor_code.toLowerCase().includes(q) ||
        r.vendor_name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.ref_voucher_no.toLowerCase().includes(q) ||
        String(r.gen_no || "").includes(q) ||
        (r.bill_inv_no || "").toLowerCase().includes(q)
    )
  }, [records, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const selectedRows = useMemo(
    () => records.filter((r) => selectedKeys.has(r.row_key)),
    [records, selectedKeys]
  )

  const summaryTotals = useMemo(() => {
    const target = mode === "DISPLAY" ? filteredData : selectedRows
    return target.reduce(
      (acc, r) => ({
        count: acc.count + 1,
        base: acc.base + (Number(r.base_amount) || 0),
        vat: acc.vat + (Number(r.vat_amount) || 0),
      }),
      { count: 0, base: 0, vat: 0 }
    )
  }, [filteredData, mode, selectedRows])

  const toggleRow = (rowKey: string) => {
    setFormError("")
    if (errorField === "selection") setErrorField("")
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(rowKey)) next.delete(rowKey)
      else next.add(rowKey)
      return next
    })
  }

  const handleSelectAllFiltered = () => {
    setFormError("")
    if (errorField === "selection") setErrorField("")
    setSelectedKeys(new Set(filteredData.map((r) => r.row_key)))
  }

  const handleClearSelection = () => {
    setSelectedKeys(new Set())
  }

  const handleOpenConfirm = useCallback(() => {
    if (mode === "DISPLAY") return
    if (selectedRows.length === 0) {
      setFormError(
        mode === "CORRECT"
          ? "กรุณาเลือกรายการที่ต้องการถอนออกจากงวดยื่นอย่างน้อย 1 รายการ"
          : "กรุณาเลือกรายการใบกำกับภาษีซื้ออย่างน้อย 1 รายการ"
      )
      setErrorField("selection")
      return
    }
    setFormError("")
    setErrorField("")
    setConfirmOpen(true)
  }, [mode, selectedRows.length])

  const handleCommitAction = useCallback(async () => {
    if (submitting || selectedRows.length === 0) return
    setSubmitting(true)
    setFormError("")
    setErrorField("")
    try {
      const endpoint =
        mode === "CORRECT" ? "/api/v1/tax/apm320c/unselect" : "/api/v1/tax/apm320c/select"
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          dept_code: deptCode,
          month: month.trim(),
          period,
          vat_pct_opt: vatPctOpt,
          selected_keys: selectedRows.map((r) => r.row_key),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const detail = json?.detail || {}
        setFormError(detail.message || "ไม่สามารถบันทึกข้อมูลได้")
        setErrorField(detail.field || "selection")
        setConfirmOpen(false)
        return
      }
      setConfirmOpen(false)
      setSuccessMessage(json.message || "บันทึกข้อมูลเรียบร้อยแล้ว")
      setTimeout(() => setSuccessMessage(""), 5000)
      await fetchRecords()
    } catch {
      setFormError("เกิดข้อผิดพลาดในการบันทึกข้อมูล")
      setConfirmOpen(false)
    } finally {
      setSubmitting(false)
    }
  }, [branchCode, companyCode, deptCode, fetchRecords, mode, month, period, selectedRows, submitting, vatPctOpt])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmOpen) {
        if (e.key === "F1") {
          e.preventDefault()
          handleCommitAction()
        } else if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          if (!submitting) setConfirmOpen(false)
        }
        return
      }
      if (lookupKind || detailRecord) {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setLookupKind(null)
          setDetailRecord(null)
        }
        return
      }

      if (e.key === "F1") {
        e.preventDefault()
        setMode("DISPLAY")
        setPage(1)
      } else if (e.key === "F5") {
        e.preventDefault()
        setMode("CORRECT")
        setPage(1)
      } else if (e.key === "F2" || e.key === "F4") {
        e.preventDefault()
        setLookupKind("department")
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/tax")
      } else if (e.key === "F12") {
        e.preventDefault()
        setMode("SELECT")
        setPage(1)
      } else if (e.key === "Enter") {
        const tag = (e.target as HTMLElement)?.tagName
        if (tag !== "INPUT" && tag !== "SELECT" && tag !== "BUTTON" && mode !== "DISPLAY") {
          e.preventDefault()
          handleOpenConfirm()
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [confirmOpen, detailRecord, handleCommitAction, handleOpenConfirm, lookupKind, mode, router, submitting])

  const deptNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    for (const d of meta?.departments ?? []) {
      map[d.code] = d.name
    }
    return map
  }, [meta])

  const companyLabel = useMemo(() => {
    const found = meta?.companies?.find((c) => c.code === companyCode)
    return found ? `${found.code} — ${found.name}` : companyCode
  }, [companyCode, meta])

  const branchLabel = useMemo(() => {
    const found = meta?.branches?.find((b) => b.code === branchCode)
    return found ? `${found.code} — ${found.name}` : branchCode
  }, [branchCode, meta])

  const lookupOptions = useMemo(() => {
    if (lookupKind === "company") return meta?.companies ?? []
    if (lookupKind === "branch") return meta?.branches ?? []
    if (lookupKind === "department") return meta?.departments ?? []
    return []
  }, [lookupKind, meta])

  const subtitle =
    mode === "DISPLAY"
      ? `แสดงรายการใบกำกับภาษีซื้อที่เลือกยื่น ภ.พ.30 แล้ว ในเดือนภาษี ${month}`
      : mode === "CORRECT"
      ? `เลือกรายการใบกำกับภาษีซื้อที่ต้องการถอนออกจากงวดยื่น ${month}`
      : `เลือกรายการใบกำกับภาษีซื้อที่ต้องการยื่น ภ.พ.30 ในเดือนภาษี ${month}`

  const colCount = mode === "SELECT" ? 10 : 9

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950">
      {/* Header มาตรฐานกลาง (ภาษาไทยสะอาด ไม่มีปุ่มบนหัวหน้าจอ) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600">
            <CheckSquare className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              เลือกใบกำกับที่ต้องยื่น
            </h1>
            <p className="text-[11px] text-slate-500">{subtitle}</p>
          </div>
        </div>
      </div>

      <Apm320HeaderCard
        meta={meta}
        mode={mode}
        onModeChange={(next) => {
          setMode(next)
          setPage(1)
          setFormError("")
          setErrorField("")
        }}
        companyCode={companyCode}
        onCompanyChange={(val) => {
          setCompanyCode(val)
          setPage(1)
        }}
        branchCode={branchCode}
        onBranchChange={(val) => {
          setBranchCode(val)
          setPage(1)
        }}
        deptCode={deptCode}
        onDeptChange={(val) => {
          setDeptCode(val)
          setPage(1)
        }}
        startDate={startDate}
        onStartDateChange={(val) => {
          setStartDate(val)
          setPage(1)
        }}
        month={month}
        onMonthChange={(val) => {
          setMonth(val)
          setPage(1)
          if (errorField === "month") setErrorField("")
        }}
        vatPctOpt={vatPctOpt}
        onVatPctOptChange={(val) => {
          setVatPctOpt(val)
          setPage(1)
        }}
        period={period}
        onPeriodChange={(val) => {
          setPeriod(val)
          setPage(1)
        }}
        search={search}
        onSearchChange={(val) => {
          setSearch(val)
          setPage(1)
        }}
        onOpenLookup={(kind) => setLookupKind(kind)}
        formError={formError}
        errorField={errorField}
        successMessage={successMessage}
      />

      {/* Sub-Header Bar */}
      {mode !== "DISPLAY" && (
        <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSelectAllFiltered}
              disabled={filteredData.length === 0}
              className="h-6 text-[11px] px-2.5 border-slate-300"
            >
              เลือกทั้งหมด
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearSelection}
              disabled={selectedKeys.size === 0}
              className="h-6 text-[11px] px-2.5 border-slate-300"
            >
              ยกเลิกเลือกทั้งหมด
            </Button>
            <span className="text-[11px] text-slate-400 italic hidden md:inline">
              * ดับเบิลคลิกที่แถวเพื่อดูรายละเอียดเอกสาร
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="text-slate-600 dark:text-slate-400">
              เลือกแล้ว: <strong className="text-rose-600 font-bold">{selectedRows.length}</strong> /{" "}
              {filteredData.length} รายการ
            </span>
            <span className="text-slate-600 dark:text-slate-400">
              ภาษีที่เลือก: <strong className="text-rose-600 font-bold">฿{formatCurrency(summaryTotals.vat)}</strong>
            </span>
          </div>
        </div>
      )}

      {/* Table Area */}
      <div className="flex-1 overflow-auto p-3 bg-white dark:bg-slate-900">
        <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="hover:bg-transparent border-b border-slate-200 dark:border-slate-700">
                {mode !== "DISPLAY" && (
                  <TableHead className="w-14 text-center text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                    เลือก
                  </TableHead>
                )}
                <TableHead className="w-12 text-center text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                  #
                </TableHead>
                <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                  วันที่ใบกำกับ
                </TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                  เลขที่ใบกำกับภาษี
                </TableHead>
                {mode === "SELECT" && (
                  <>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      รายละเอียด
                    </TableHead>
                    <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      รหัสผู้ขาย
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      ชื่อผู้จำหน่าย
                    </TableHead>
                  </>
                )}
                {mode === "DISPLAY" && (
                  <>
                    <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      เลขที่รันยื่น
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      อ้างอิงบัญชี
                    </TableHead>
                    <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      วันที่อ้างอิง
                    </TableHead>
                  </>
                )}
                {mode === "CORRECT" && (
                  <>
                    <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      เลขที่รันยื่น
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      รายละเอียด
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      ชื่อผู้จำหน่าย
                    </TableHead>
                  </>
                )}
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5 text-right">
                  มูลค่าฐานภาษี
                </TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5 text-right">
                  ภาษีซื้อ
                </TableHead>
                {mode === "SELECT" && (
                  <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                    เลขที่ใบสำคัญอ้างอิง
                  </TableHead>
                )}
                {mode === "DISPLAY" && (
                  <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                    ใบส่งของอ้างอิง
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={colCount} className="h-48 text-center text-slate-400 text-xs">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลใบกำกับภาษีซื้อ...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={colCount} className="h-48 text-center text-slate-400 text-xs">
                    ไม่พบรายการใบกำกับภาษีซื้อตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((item, idx) => {
                  const isChecked = selectedKeys.has(item.row_key)
                  const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isHighlighted = highlightedKey === item.row_key
                  return (
                    <TableRow
                      key={item.row_key}
                      onClick={() => {
                        setHighlightedKey(item.row_key)
                        if (mode !== "DISPLAY") toggleRow(item.row_key)
                      }}
                      onDoubleClick={() => setDetailRecord(item)}
                      title="ดับเบิลคลิกเพื่อดูรายละเอียดเอกสาร"
                      className={cn(
                        "h-8 border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/50 dark:hover:bg-slate-800/50 cursor-pointer select-none transition-colors",
                        isChecked && "bg-rose-50/60 dark:bg-rose-950/25",
                        isHighlighted && "ring-1 ring-inset ring-amber-300"
                      )}
                    >
                      {mode !== "DISPLAY" && (
                        <TableCell className="text-center py-1" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRow(item.row_key)}
                            className="rounded border-slate-300 text-rose-600 cursor-pointer"
                          />
                        </TableCell>
                      )}
                      <TableCell className="text-center text-xs font-mono text-slate-400 py-1">
                        {globalIdx}
                      </TableCell>
                      <TableCell className="text-center text-xs font-mono py-1">{item.tax_date}</TableCell>
                      <TableCell className="text-xs font-mono font-bold text-red-700 dark:text-red-400 py-1">
                        {item.tax_invoice_no}
                      </TableCell>
                      {mode === "SELECT" && (
                        <>
                          <TableCell className="text-xs py-1 max-w-[200px] truncate">{item.description}</TableCell>
                          <TableCell className="text-xs font-mono text-center py-1">{item.vendor_code}</TableCell>
                          <TableCell className="text-xs font-medium py-1 max-w-[220px] truncate">
                            {item.vendor_name}
                          </TableCell>
                        </>
                      )}
                      {mode === "DISPLAY" && (
                        <>
                          <TableCell className="text-xs font-mono text-center font-bold text-slate-700 dark:text-slate-200 py-1">
                            {item.gen_no > 0 ? item.gen_no : "-"}
                          </TableCell>
                          <TableCell className="text-xs font-mono py-1">{item.ref_voucher_no}</TableCell>
                          <TableCell className="text-xs font-mono text-center py-1">{item.doc_date}</TableCell>
                        </>
                      )}
                      {mode === "CORRECT" && (
                        <>
                          <TableCell className="text-xs font-mono text-center font-bold text-slate-700 dark:text-slate-200 py-1">
                            {item.gen_no > 0 ? item.gen_no : "-"}
                          </TableCell>
                          <TableCell className="text-xs py-1 max-w-[200px] truncate">{item.description}</TableCell>
                          <TableCell className="text-xs font-medium py-1 max-w-[220px] truncate">
                            {item.vendor_name}
                          </TableCell>
                        </>
                      )}
                      <TableCell className="text-xs font-mono text-right py-1">
                        ฿{formatCurrency(item.base_amount)}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-right py-1 font-semibold text-rose-600">
                        ฿{formatCurrency(item.vat_amount)}
                      </TableCell>
                      {mode === "SELECT" && (
                        <TableCell className="text-xs font-mono text-center py-1 text-slate-600 dark:text-slate-300">
                          {item.ref_doc_no > 0 ? item.ref_doc_no : "-"}
                        </TableCell>
                      )}
                      {mode === "DISPLAY" && (
                        <TableCell className="text-xs font-mono py-1 text-blue-700 dark:text-blue-400">
                          {item.bill_inv_no
                            ? `${item.bill_inv_no} (${item.bill_doc_code}-${String(item.bill_doc_no).padStart(6, "0")})`
                            : "-"}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Sticky Single-Line Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0 text-xs select-none gap-2">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
          <span>
            แสดง {paginatedData.length} จากทั้งหมด{" "}
            <strong className="text-slate-900 dark:text-slate-100 font-mono">{filteredData.length}</strong> รายการ
          </span>
          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700" />
          <span>
            {mode === "DISPLAY" ? "ฐานภาษีรวม:" : "ฐานภาษีที่เลือก:"}{" "}
            <strong className="text-slate-900 dark:text-slate-100 font-mono font-semibold">
              ฿{formatCurrency(summaryTotals.base)}
            </strong>
          </span>
          <span>
            {mode === "DISPLAY" ? "ภาษีซื้อรวม:" : "ภาษีซื้อที่เลือก:"}{" "}
            <strong className="text-rose-600 font-mono font-bold">
              ฿{formatCurrency(summaryTotals.vat)}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono px-1 text-slate-700 dark:text-slate-300">
            {page} / {totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {mode !== "DISPLAY" && (
            <Button
              type="button"
              size="sm"
              onClick={handleOpenConfirm}
              disabled={loading || submitting}
              className={cn(
                "h-7 text-xs px-3 gap-1.5 text-white",
                mode === "CORRECT" ? "bg-amber-600 hover:bg-amber-700" : "bg-rose-600 hover:bg-rose-700"
              )}
            >
              {mode === "CORRECT" ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>ถอนรายการที่เลือก (Enter)</span>
                </>
              ) : (
                <>
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>ยืนยันเลือกยื่น (Enter)</span>
                </>
              )}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white"
            onClick={() => router.push("/tax")}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>ออก (F3)</span>
          </Button>
        </div>
      </div>

      <Apm320LookupModal
        open={Boolean(lookupKind)}
        kind={lookupKind}
        options={lookupOptions}
        selectedCode={
          lookupKind === "company"
            ? companyCode
            : lookupKind === "branch"
            ? branchCode
            : deptCode
        }
        onSelect={(code) => {
          if (lookupKind === "company") setCompanyCode(code)
          else if (lookupKind === "branch") setBranchCode(code)
          else if (lookupKind === "department") setDeptCode(code)
          setPage(1)
        }}
        onClose={() => setLookupKind(null)}
      />

      <Apm320ConfirmModal
        open={confirmOpen}
        mode={mode}
        month={month}
        period={period}
        companyLabel={companyLabel}
        branchLabel={branchLabel}
        selectedRows={selectedRows}
        submitting={submitting}
        onConfirm={handleCommitAction}
        onClose={() => setConfirmOpen(false)}
      />

      <Apm320DetailModal
        open={Boolean(detailRecord)}
        record={detailRecord}
        deptNameMap={deptNameMap}
        onClose={() => setDetailRecord(null)}
      />
    </div>
  )
}
