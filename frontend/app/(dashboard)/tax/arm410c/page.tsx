"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  FileEdit,
  RefreshCw,
  ArrowLeft,
  Search,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  Save,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface LookupOption {
  code: string
  name: string
}

interface Arm410Item {
  yar: number
  cmp: string
  brn: string
  dep: string
  dept_name: string
  dcd: string
  dno: number
  seq: number
  voucher_no: string
  doc_date: string
  cert_no: string
  cert_date: string
  customer_code: string
  payee_name: string
  address: string
  income_type_code: string
  income_type_name: string
  wht_rate: number
  base_amount: number
  wht_amount: number
  confirmed: boolean
}

function getFirstOfMonthDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export default function Arm410cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่" },
    { code: "01", name: "สาขาแกลง" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [deptCode, setDeptCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getFirstOfMonthDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [rateGroup, setRateGroup] = useState<"ALL" | "1" | "2">("ALL")
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "CONFIRMED">("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Arm410Item[]>([])
  const [totalBase, setTotalBase] = useState(0)
  const [totalWht, setTotalWht] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)

  const [editing, setEditing] = useState<Arm410Item | null>(null)
  const [editCertNo, setEditCertNo] = useState("")
  const [editCertDate, setEditCertDate] = useState("")
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<"cert_no" | "cert_date" | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/tax/apr450c/lookups`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches) && d.branches.length > 0) setBranches(d.branches)
        if (Array.isArray(d.departments)) setDepartments(d.departments)
      })
      .catch(() => {})
  }, [])

  const fetchList = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        dept_code: deptCode,
        start_date: dateFrom,
        end_date: dateTo,
        rate_group: rateGroup,
        status_filter: statusFilter,
      })
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())
      const res = await fetch(`${API_BASE}/api/v1/tax/arm410c?${qs.toString()}`)
      if (res.ok) {
        const d = await res.json()
        setItems(Array.isArray(d.items) ? d.items : [])
        setTotalBase(Number(d.total_base || 0))
        setTotalWht(Number(d.total_wht || 0))
        setPage(1)
      }
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, deptCode, dateFrom, dateTo, rateGroup, statusFilter, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => { fetchList() }, 180)
    return () => clearTimeout(t)
  }, [fetchList])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing) {
        if (e.key === "Escape") setEditing(null)
        return
      }
      if (e.key === "F3") { e.preventDefault(); router.push("/") }
      else if (e.key === "F12") { e.preventDefault(); fetchList() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router, fetchList, editing])

  const openEditModal = (it: Arm410Item) => {
    setEditing(it)
    setEditCertNo(it.cert_no || "")
    setEditCertDate(it.cert_date && it.cert_date !== "-" ? it.cert_date : it.doc_date)
    setFormError(null)
    setErrorField(null)
  }

  const handleSave = async () => {
    if (!editing) return
    if (!editCertNo.trim()) {
      setFormError("กรุณาระบุเลขที่หนังสือรับรองการหักภาษี ณ ที่จ่าย")
      setErrorField("cert_no")
      return
    }
    if (!editCertDate.trim() || editCertDate.trim().length < 6) {
      setFormError("กรุณาระบุวันที่ออกหนังสือรับรองให้ถูกต้อง (DD/MM/YY)")
      setErrorField("cert_date")
      return
    }
    setSaving(true)
    setFormError(null)
    setErrorField(null)
    try {
      const res = await fetch(`${API_BASE}/api/v1/tax/arm410c`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          yar: editing.yar,
          cmp: editing.cmp,
          brn: editing.brn,
          dcd: editing.dcd,
          dno: editing.dno,
          seq: editing.seq,
          cert_no: editCertNo.trim(),
          cert_date: editCertDate.trim(),
        }),
      })
      const d = await res.json()
      if (!res.ok || !d.success) {
        setFormError(d.error || "ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจสอบอีกครั้ง")
        if ((d.error || "").includes("วันที่")) setErrorField("cert_date")
        else setErrorField("cert_no")
        return
      }
      setEditing(null)
      setToastMsg(d.message || "บันทึกข้อมูลเรียบร้อยแล้ว")
      setTimeout(() => setToastMsg(null), 3500)
      fetchList()
    } catch {
      setFormError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้")
    } finally {
      setSaving(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Header มาตรฐานกลาง */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600">
            <FileEdit className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              แก้ไขหนังสือรับรองการหักภาษี ณ ที่จ่าย
            </h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length} รายการ · จำนวนเงินที่จ่ายรวม {formatCurrency(totalBase)} บาท · ภาษีหัก ณ ที่จ่ายรวม{" "}
              <span className="font-bold text-amber-700 dark:text-amber-400">{formatCurrency(totalWht)} บาท</span>
            </p>
          </div>
        </div>
        {toastMsg && (
          <div className="rounded-md border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> {toastMsg}
          </div>
        )}
      </div>

      {/* Criteria Bar — Inline 2 แถวครบทุกตัวกรองตามต้นฉบับ ARM410 SCRN01+SCRN02 */}
      <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2 space-y-2">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
          <div className="md:col-span-3 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
            >
              {companies.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">สาขา</label>
            <select
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium"
            >
              <option value="ALL">ทุกสาขา</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">แผนก</label>
            <select
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium"
            >
              <option value="ALL">ทุกแผนก</option>
              {departments.map((d) => (
                <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">อัตราภาษี</label>
            <select
              value={rateGroup}
              onChange={(e) => setRateGroup(e.target.value as "ALL" | "1" | "2")}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-blue-700 dark:text-blue-300"
            >
              <option value="ALL">ทั้งหมด (1–10%)</option>
              <option value="1">1 — อัตรา 1–2%</option>
              <option value="2">2 — อัตรา 3–10%</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">ช่วงวันที่</label>
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <AS400DatePicker value={dateFrom} onChange={setDateFrom} className="h-7 text-xs w-28" />
              <span className="text-slate-400 text-[11px]">ถึง</span>
              <AS400DatePicker value={dateTo} onChange={setDateTo} className="h-7 text-xs w-28" />
            </div>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">สถานะ</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "ALL" | "PENDING" | "CONFIRMED")}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="PENDING">รอตรวจสอบ / แก้ไข</option>
              <option value="CONFIRMED">ยืนยันแล้ว</option>
            </select>
          </div>

          <div className="md:col-span-5 flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาเลขที่หนังสือรับรอง, ชื่อผู้จ่ายเงิน, เลขใบสำคัญ..."
                className="h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ตารางรายการ (ตาม SFL03) */}
      <div className="flex-1 min-h-0 overflow-auto bg-card">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 border-b border-border text-[11px] text-slate-600 dark:text-slate-300">
            <tr>
              <th className="py-2 px-2 text-center font-semibold w-10">#</th>
              <th className="py-2 px-2 text-left font-semibold w-32">เลขที่หนังสือรับรอง</th>
              <th className="py-2 px-2 text-center font-semibold w-22">วันที่ออกหนังสือ</th>
              <th className="py-2 px-2 text-left font-semibold">ชื่อผู้จ่ายเงิน / ลูกค้า</th>
              <th className="py-2 px-2 text-left font-semibold w-36">ประเภทเงินได้</th>
              <th className="py-2 px-2 text-center font-semibold w-14">อัตรา</th>
              <th className="py-2 px-2 text-right font-semibold w-28">จำนวนเงินที่จ่าย</th>
              <th className="py-2 px-2 text-right font-semibold w-24 text-amber-700 dark:text-amber-400">ภาษีหัก ณ ที่จ่าย</th>
              <th className="py-2 px-2 text-left font-semibold w-26">เลขใบสำคัญ</th>
              <th className="py-2 px-2 text-center font-semibold w-24">สถานะ</th>
              <th className="py-2 px-2 text-center font-semibold w-20">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr>
                <td colSpan={11} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />
                  กำลังโหลดรายการหนังสือรับรองการหักภาษี ณ ที่จ่าย...
                </td>
              </tr>
            ) : pagedItems.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-12 text-center text-slate-400">
                  ไม่พบรายการหนังสือรับรองการหักภาษี ณ ที่จ่ายตามเงื่อนไขที่ระบุ
                </td>
              </tr>
            ) : (
              pagedItems.map((it, idx) => (
                <tr
                  key={`${it.yar}-${it.cmp}-${it.brn}-${it.dcd}-${it.dno}-${it.seq}`}
                  onDoubleClick={() => openEditModal(it)}
                  className="hover:bg-blue-50/50 dark:hover:bg-blue-950/20 cursor-pointer transition-colors"
                >
                  <td className="py-1.5 px-2 text-center text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                  <td className="py-1.5 px-2 font-mono font-semibold text-rose-700 dark:text-rose-400">{it.cert_no || "-"}</td>
                  <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-400">{it.cert_date}</td>
                  <td className="py-1.5 px-2">
                    <div className="font-semibold text-slate-800 dark:text-slate-100">{it.payee_name}</div>
                    {it.customer_code && <div className="text-[10px] text-slate-400">รหัส: {it.customer_code}</div>}
                  </td>
                  <td className="py-1.5 px-2 text-slate-700 dark:text-slate-300">
                    {it.income_type_code ? `${it.income_type_code} — ` : ""}{it.income_type_name}
                  </td>
                  <td className="py-1.5 px-2 text-center text-slate-600">{it.wht_rate}%</td>
                  <td className="py-1.5 px-2 text-right font-mono font-medium">{formatCurrency(it.base_amount)}</td>
                  <td className="py-1.5 px-2 text-right font-mono font-bold text-amber-700 dark:text-amber-400">{formatCurrency(it.wht_amount)}</td>
                  <td className="py-1.5 px-2 font-mono text-slate-600 dark:text-slate-400">{it.voucher_no}</td>
                  <td className="py-1.5 px-2 text-center">
                    {it.confirmed ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> ยืนยันแล้ว
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[10px] font-semibold">
                        <Clock className="w-3 h-3" /> รอตรวจสอบ
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-center">
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[11px] gap-1" onClick={() => openEditModal(it)}>
                      <Pencil className="w-3 h-3" /> แก้ไข
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={6} className="py-2 px-3 text-right text-slate-700 dark:text-slate-200">
                  รวมทั้งสิ้น ({items.length} รายการ)
                </td>
                <td className="py-2 px-2 text-right font-mono text-slate-900 dark:text-white">{formatCurrency(totalBase)}</td>
                <td className="py-2 px-2 text-right font-mono text-amber-700 dark:text-amber-400">{formatCurrency(totalWht)}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Pagination + Footer Action Bar */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
          <span>ทั้งหมด <b>{items.length}</b> รายการ (ดับเบิลคลิกแถวเพื่อแก้ไขเลขที่/วันที่หนังสือรับรอง)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500 mr-1">หน้า {page} / {totalPages}</span>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      <div className="shrink-0 bg-slate-50 dark:bg-slate-950 border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={fetchList} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F12)
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={() => router.push("/")}>
          <ArrowLeft className="w-3.5 h-3.5" /> ออก (F3)
        </Button>
      </div>

      {/* Edit Modal (ตาม SCRN03 + SCRN04) */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-rose-600" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  แก้ไขหนังสือรับรองการหักภาษี ณ ที่จ่าย
                </h2>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditing(null)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขใบสำคัญ:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{editing.voucher_no} ({editing.doc_date})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ชื่อผู้จ่ายเงิน / ลูกค้า:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 text-right">{editing.payee_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">จำนวนเงินที่จ่าย / ภาษี ({editing.wht_rate}%):</span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                    {formatCurrency(editing.base_amount)} / {formatCurrency(editing.wht_amount)} บาท
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    เลขที่หนังสือรับรอง *
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={editCertNo}
                    onChange={(e) => {
                      setEditCertNo(e.target.value)
                      if (errorField === "cert_no") { setErrorField(null); setFormError(null) }
                    }}
                    className={`h-8 w-full rounded-md border px-2.5 text-xs font-mono font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                      errorField === "cert_no"
                        ? "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 text-rose-700"
                        : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    วันที่ออกหนังสือรับรอง *
                  </label>
                  <AS400DatePicker
                    value={editCertDate}
                    onChange={(v: string) => {
                      setEditCertDate(v)
                      if (errorField === "cert_date") { setErrorField(null); setFormError(null) }
                    }}
                    className={`h-8 text-xs w-full ${
                      errorField === "cert_date"
                        ? "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 text-rose-700"
                        : ""
                    }`}
                  />
                </div>
              </div>

              {formError && (
                <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setEditing(null)} disabled={saving}>
                ยกเลิก
              </Button>
              <Button size="sm" className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                ยืนยันบันทึก
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
