"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  LogOut,
  Printer,
  RefreshCw,
} from "lucide-react"
import { as400SortCompare, cn, formatCurrency, formatDocNo } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
  fetchGlYears,
  GL_API_BASE,
} from "../_shared/glUtils"
import { GlDocCodeLookupModal } from "../_shared/GlLinkingLookups"
import { Apr410CriteriaForm } from "./Apr410CriteriaForm"
import { Apr410VoucherTemplate } from "./Apr410VoucherTemplate"
import {
  Apr410BranchOption,
  Apr410Criteria,
  Apr410MetaResponse,
  Apr410Voucher,
  getApr410VoucherKey,
  getTemplateThaiTitle,
} from "./types"

const PAGE_SIZE = 10

export default function Apr410cPage() {
  const router = useRouter()

  const fallbackYear = String(new Date().getFullYear()).slice(-2)
  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [branches, setBranches] = useState<Apr410BranchOption[]>([])
  const [years, setYears] = useState<string[]>([fallbackYear])

  const [criteria, setCriteria] = useState<Apr410Criteria>({
    year: fallbackYear,
    company_code: "99",
    branch_code: "",
    from_doc_code: "",
    to_doc_code: "",
    from_doc_no: 0,
    to_doc_no: 0,
  })

  const [vouchers, setVouchers] = useState<Apr410Voucher[]>([])
  const [loading, setLoading] = useState(false)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageMsg, setPageMsg] = useState<string | null>(null)

  const [page, setPage] = useState(1)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [previewVoucher, setPreviewVoucher] = useState<Apr410Voucher | null>(null)
  const [docLookupTarget, setDocLookupTarget] = useState<"from" | "to" | null>(
    null
  )

  const loadMeta = useCallback(async (cmpCode: string) => {
    try {
      const qs = new URLSearchParams({ company_code: cmpCode || "99" })
      const res = await fetch(`${GL_API_BASE}/apr410/meta?${qs.toString()}`)
      if (res.ok) {
        const meta: Apr410MetaResponse = await res.json()
        if (Array.isArray(meta.companies) && meta.companies.length > 0) {
          setCompanies(meta.companies)
        } else {
          const fallbackCmps = await fetchGlCompanies()
          if (fallbackCmps.length > 0) setCompanies(fallbackCmps)
        }
        if (Array.isArray(meta.branches)) {
          setBranches(meta.branches)
        }
        if (Array.isArray(meta.years) && meta.years.length > 0) {
          setYears(meta.years)
          setCriteria((prev) =>
            meta.years!.includes(prev.year)
              ? prev
              : { ...prev, year: meta.years![0] }
          )
        } else {
          const fallbackYrs = await fetchGlYears(cmpCode)
          setYears(fallbackYrs)
        }
        return
      }
      const [fallbackCmps, fallbackYrs] = await Promise.all([
        fetchGlCompanies(),
        fetchGlYears(cmpCode),
      ])
      if (fallbackCmps.length > 0) setCompanies(fallbackCmps)
      if (fallbackYrs.length > 0) setYears(fallbackYrs)
    } catch {
      const [fallbackCmps, fallbackYrs] = await Promise.all([
        fetchGlCompanies(),
        fetchGlYears(cmpCode),
      ])
      if (fallbackCmps.length > 0) setCompanies(fallbackCmps)
      if (fallbackYrs.length > 0) setYears(fallbackYrs)
    }
  }, [])

  useEffect(() => {
    loadMeta(criteria.company_code)
  }, [criteria.company_code, loadMeta])

  const fetchVouchers = useCallback(
    async (c: Apr410Criteria) => {
      setLoading(true)
      setPageError(null)
      setPageMsg(null)
      try {
        const qs = new URLSearchParams({
          year: c.year || fallbackYear,
          company_code: c.company_code || "99",
          branch_code: c.branch_code || "",
          from_doc_code: c.from_doc_code.trim().toUpperCase(),
          to_doc_code: c.to_doc_code.trim().toUpperCase(),
          from_doc_no: String(c.from_doc_no || 0),
          to_doc_no: String(c.to_doc_no || 0),
        })
        const res = await fetch(`${GL_API_BASE}/apr410/vouchers?${qs.toString()}`)
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(
            extractApiError(json, "ไม่สามารถดึงข้อมูลใบสำคัญสำหรับพิมพ์ได้")
          )
        }
        const list: Apr410Voucher[] = Array.isArray(json?.vouchers)
          ? json.vouchers
          : []
        list.sort((a, b) => {
          const c1 = as400SortCompare(a.doc_code, b.doc_code)
          if (c1 !== 0) return c1
          return Number(a.doc_no || 0) - Number(b.doc_no || 0)
        })
        setVouchers(list)
        setPage(1)
        setSelectedKeys(list.length > 0 ? [getApr410VoucherKey(list[0])] : [])
        if (list.length === 0) {
          setPageMsg("ไม่พบใบสำคัญตามเงื่อนไขที่ระบุ")
        }
      } catch (err) {
        setPageError(
          extractApiError(err, "ไม่สามารถดึงข้อมูลใบสำคัญสำหรับพิมพ์ได้")
        )
        setVouchers([])
        setSelectedKeys([])
      } finally {
        setLoading(false)
      }
    },
    [fallbackYear]
  )

  useEffect(() => {
    fetchVouchers(criteria)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const totalPages = Math.max(1, Math.ceil(vouchers.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedVouchers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return vouchers.slice(start, start + PAGE_SIZE)
  }, [vouchers, safePage])

  const selectedVouchers = useMemo(() => {
    if (selectedKeys.length === 0) return []
    const keySet = new Set(selectedKeys)
    return vouchers.filter((v) => keySet.has(getApr410VoucherKey(v)))
  }, [vouchers, selectedKeys])

  const allPageSelected =
    pagedVouchers.length > 0 &&
    pagedVouchers.every((v) => selectedKeys.includes(getApr410VoucherKey(v)))

  const toggleSelectRow = (v: Apr410Voucher) => {
    const k = getApr410VoucherKey(v)
    setSelectedKeys((prev) =>
      prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
    )
  }

  const toggleSelectPage = () => {
    const pageKeys = pagedVouchers.map(getApr410VoucherKey)
    if (allPageSelected) {
      setSelectedKeys((prev) => prev.filter((k) => !pageKeys.includes(k)))
    } else {
      setSelectedKeys((prev) => Array.from(new Set([...prev, ...pageKeys])))
    }
  }

  const handleBatchPrint = useCallback(() => {
    if (previewVoucher) {
      printElement("apr410-preview-print-area", "พิมพ์แบบฟอร์มใบสำคัญ")
      return
    }
    const targets = selectedVouchers.length > 0 ? selectedVouchers : vouchers
    if (targets.length === 0) {
      setPageError("กรุณาค้นหาและเลือกใบสำคัญที่ต้องการพิมพ์อย่างน้อย 1 รายการ")
      return
    }
    setPageError(null)
    printElement("apr410-batch-print-area", "พิมพ์แบบฟอร์มใบสำคัญ")
  }, [previewVoucher, selectedVouchers, vouchers])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (docLookupTarget) return
      if (e.key === "F8") {
        e.preventDefault()
        handleBatchPrint()
      } else if (e.key === "F12") {
        if (previewVoucher) {
          e.preventDefault()
          setPreviewVoucher(null)
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (previewVoucher) setPreviewVoucher(null)
        else router.push("/gl")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [docLookupTarget, previewVoucher, handleBatchPrint, router])

  const printTargets = selectedVouchers.length > 0 ? selectedVouchers : vouchers

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Header + Criteria Bar (shrink-0, ZERO buttons in top title row) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
            <Printer className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              พิมพ์แบบฟอร์มใบสำคัญ
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              ค้นหา ตรวจสอบตัวอย่าง และสั่งพิมพ์ใบสำคัญจ่าย ใบสำคัญรับ และใบสำคัญทั่วไป
            </p>
          </div>
        </div>

        <Apr410CriteriaForm
          criteria={criteria}
          onChange={(patch) => setCriteria((prev) => ({ ...prev, ...patch }))}
          years={years}
          companies={companies}
          branches={branches}
          loading={loading}
          onSearch={() => fetchVouchers(criteria)}
          onOpenDocLookup={(target) => setDocLookupTarget(target)}
        />

        {pageError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{pageError}</span>
          </div>
        )}
        {pageMsg && (
          <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{pageMsg}</span>
          </div>
        )}
      </div>

      {/* Results Table — Table-Only Scroll Lock */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3">
        <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
          <Table containerClassName="flex-1 min-h-0 overflow-auto">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
                <TableHead className="w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectPage}
                    aria-label="เลือกทั้งหมดในหน้านี้"
                    className="h-3.5 w-3.5 accent-emerald-600 cursor-pointer"
                  />
                </TableHead>
                <TableHead className="w-10 text-center font-mono text-xs font-semibold">
                  #
                </TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold">
                  ประเภทใบสำคัญ
                </TableHead>
                <TableHead className="w-24 text-center font-mono text-xs font-semibold">
                  วันที่
                </TableHead>
                <TableHead className="w-16 text-center font-mono text-xs font-semibold">
                  รหัส
                </TableHead>
                <TableHead className="w-36 font-mono text-xs font-semibold">
                  เลขที่เอกสาร
                </TableHead>
                <TableHead className="min-w-[160px] text-xs font-semibold">
                  คู่ค้า / ผู้เกี่ยวข้อง
                </TableHead>
                <TableHead className="w-16 text-center text-xs font-semibold">
                  รายการ
                </TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold">
                  เดบิต
                </TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold">
                  เครดิต
                </TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold">
                  ตัวอย่าง
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={11}
                    className="h-52 text-center text-xs text-slate-400"
                  >
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2 text-emerald-600" />
                    กำลังค้นหาข้อมูลใบสำคัญ...
                  </TableCell>
                </TableRow>
              ) : pagedVouchers.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={11}
                    className="h-52 text-center text-xs text-slate-400"
                  >
                    ไม่พบใบสำคัญตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                pagedVouchers.map((v, idx) => {
                  const vKey = getApr410VoucherKey(v)
                  const isChecked = selectedKeys.includes(vKey)
                  const docNoText = `${v.voucher_prefix || ""}${v.doc_code}-${v.doc_no_formatted || formatDocNo(v.doc_no)}`
                  return (
                    <TableRow
                      key={vKey}
                      onClick={() => toggleSelectRow(v)}
                      onDoubleClick={() => setPreviewVoucher(v)}
                      title="ดับเบิลคลิกเพื่อดูตัวอย่างก่อนพิมพ์"
                      className={cn(
                        "h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-border/50 transition-colors",
                        isChecked
                          ? "bg-emerald-50 dark:bg-emerald-950/30 font-medium"
                          : "hover:bg-slate-50 dark:hover:bg-muted/40"
                      )}
                    >
                      <TableCell
                        className="text-center py-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectRow(v)}
                          aria-label={`เลือกใบสำคัญ ${docNoText}`}
                          className="h-3.5 w-3.5 accent-emerald-600 cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {(safePage - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center py-1 font-medium text-slate-700 dark:text-slate-300">
                        {getTemplateThaiTitle(v.template_type)}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">
                        {v.doc_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                        {v.doc_code}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-100 py-1 whitespace-nowrap">
                        {docNoText}
                      </TableCell>
                      <TableCell className="py-1 truncate max-w-[200px]">
                        {v.partner_code || v.partner_name
                          ? `${v.partner_code ? `${v.partner_code} ` : ""}${v.partner_name || ""}`
                          : "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">
                        {(v.lines || []).length}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1">
                        {formatCurrency(v.total_debit)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1">
                        {formatCurrency(v.total_credit)}
                      </TableCell>
                      <TableCell
                        className="text-center py-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewVoucher(v)}
                          className="h-6 px-2 text-[11px] gap-1"
                        >
                          <Eye className="w-3 h-3" />
                          ดูตัวอย่าง
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Pinned Footer */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>
              พบทั้งหมด{" "}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {vouchers.length.toLocaleString()}
              </strong>{" "}
              ใบสำคัญ · เลือกแล้ว{" "}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {selectedKeys.length.toLocaleString()}
              </strong>{" "}
              ใบสำคัญ
            </span>
            <span className="text-[11px] text-slate-400">
              (ดับเบิลคลิกที่แถวเพื่อดูตัวอย่างก่อนพิมพ์)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">
              หน้า {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-border/50">
          <span className="text-[11px] text-slate-500">
            F4: ค้นหารหัสเอกสาร | F8: พิมพ์ใบสำคัญ | F3: ออก
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handleBatchPrint}
              disabled={printTargets.length === 0}
              className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ใบสำคัญ (F8)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => router.push("/gl")}
              className="h-7 px-3 text-xs gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      {/* Off-screen batch print container */}
      <div className="hidden" aria-hidden="true">
        <Apr410VoucherTemplate
          vouchers={printTargets}
          containerId="apr410-batch-print-area"
        />
      </div>

      {/* Preview / Single Print Dialog */}
      <Dialog
        open={Boolean(previewVoucher)}
        onOpenChange={(o) => {
          if (!o) setPreviewVoucher(null)
        }}
      >
        <DialogContent
          showClose={false}
          className="max-w-5xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
        >
          <DialogHeader className="shrink-0 px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              ตัวอย่างก่อนพิมพ์ —{" "}
              {previewVoucher
                ? `${getTemplateThaiTitle(previewVoucher.template_type)} ${previewVoucher.voucher_prefix || ""}${previewVoucher.doc_code}-${previewVoucher.doc_no_formatted || formatDocNo(previewVoucher.doc_no)}`
                : ""}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-auto p-4 bg-slate-100 dark:bg-slate-950">
            {previewVoucher && (
              <Apr410VoucherTemplate
                vouchers={[previewVoucher]}
                containerId="apr410-preview-print-area"
              />
            )}
          </div>

          <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() =>
                printElement(
                  "apr410-preview-print-area",
                  "พิมพ์แบบฟอร์มใบสำคัญ"
                )
              }
              className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ใบสำคัญ (F8)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPreviewVoucher(null)}
              className="h-7 px-3 text-xs"
            >
              ปิด (F12)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <GlDocCodeLookupModal
        open={docLookupTarget !== null}
        onOpenChange={(o) => {
          if (!o) setDocLookupTarget(null)
        }}
        onSelect={(item) => {
          const code = item.code.slice(0, 3).toUpperCase()
          if (docLookupTarget === "from") {
            setCriteria((prev) => ({
              ...prev,
              from_doc_code: code,
              to_doc_code: prev.to_doc_code || code,
            }))
          } else if (docLookupTarget === "to") {
            setCriteria((prev) => ({ ...prev, to_doc_code: code }))
          }
          setDocLookupTarget(null)
        }}
      />
    </div>
  )
}
