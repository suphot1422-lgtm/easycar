"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { AlertCircle, CheckCircle2, LogOut, ShieldAlert } from "lucide-react"
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
  GL_API_BASE,
} from "../_shared/glUtils"
import { Glp210StatusResponse } from "./types"
import { Glp210LockDateSection } from "./Glp210LockDateSection"
import { Glp210ClearSection } from "./Glp210ClearSection"

const PAGE_SIZE = 10

export default function Glp210cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [companyCode, setCompanyCode] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [statusData, setStatusData] = useState<Glp210StatusResponse>({
    lock_date_dmy: "",
    pending_voucher_count: 0,
    pending_line_count: 0,
    pending_debit: 0,
    pending_credit: 0,
    vouchers: [],
  })
  const [lockDateInput, setLockDateInput] = useState("")

  const [loading, setLoading] = useState(true)
  const [savingLockDate, setSavingLockDate] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [lockDateError, setLockDateError] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    fetchGlCompanies().then((list) => {
      if (list.length > 0) setCompanies(list)
    })
  }, [])

  const fetchStatus = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams()
      if (companyCode && companyCode !== "ALL") {
        qs.set("company_code", companyCode)
      }
      const queryStr = qs.toString() ? `?${qs.toString()}` : ""
      const res = await fetch(`${GL_API_BASE}/glp210c/status${queryStr}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถโหลดข้อมูลสถานะการห้ามแก้ไขข้อมูลได้"))
      }
      setStatusData({
        lock_date_dmy: String(json.lock_date_dmy || ""),
        lock_date_yymmdd: json.lock_date_yymmdd,
        lock_status: json.lock_status,
        pending_voucher_count: Number(json.pending_voucher_count || 0),
        pending_line_count: Number(json.pending_line_count || 0),
        pending_debit: Number(json.pending_debit || 0),
        pending_credit: Number(json.pending_credit || 0),
        vouchers: Array.isArray(json.vouchers) ? json.vouchers : [],
      })
      if (json.lock_date_dmy) {
        setLockDateInput(String(json.lock_date_dmy))
      }
    } catch (err) {
      setErrorMsg(extractApiError(err, "ไม่สามารถโหลดข้อมูลสถานะการห้ามแก้ไขข้อมูลได้"))
    } finally {
      setLoading(false)
    }
  }, [companyCode])

  useEffect(() => {
    fetchStatus()
  }, [fetchStatus])

  const handleSaveLockDate = useCallback(async () => {
    if (savingLockDate) return
    setSavingLockDate(true)
    setErrorMsg(null)
    setLockDateError(false)
    setSuccessMsg(null)
    try {
      const res = await fetch(`${GL_API_BASE}/glp210c/lock-date`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lock_date: lockDateInput.trim() }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setLockDateError(true)
        throw new Error(extractApiError(json, "ไม่สามารถบันทึกวันที่ห้ามแก้ไขข้อมูลได้"))
      }
      setSuccessMsg(json.message || `บันทึกวันที่ห้ามแก้ไขข้อมูลระบบบัญชี (${lockDateInput.trim()}) เรียบร้อยแล้ว`)
      await fetchStatus()
    } catch (err) {
      setErrorMsg(extractApiError(err, "ไม่สามารถบันทึกวันที่ห้ามแก้ไขข้อมูลได้"))
    } finally {
      setSavingLockDate(false)
    }
  }, [savingLockDate, lockDateInput, fetchStatus])

  const handleClearDaily = useCallback(async () => {
    if (clearing) return
    setClearing(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const payload =
        companyCode && companyCode !== "ALL"
          ? { company_code: companyCode }
          : { company_code: "ALL" }
      const res = await fetch(`${GL_API_BASE}/glp210c/clear-daily`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถล็อกและล้างแฟ้มรายวันได้"))
      }
      setConfirmOpen(false)
      setSuccessMsg(json.message || "ล็อกและล้างแฟ้มรายวันเรียบร้อยแล้ว")
      await fetchStatus()
    } catch (err) {
      setConfirmOpen(false)
      setErrorMsg(extractApiError(err, "ไม่สามารถล็อกและล้างแฟ้มรายวันได้"))
    } finally {
      setClearing(false)
    }
  }, [clearing, companyCode, fetchStatus])

  const filteredVouchers = useMemo(() => {
    if (!search.trim()) return statusData.vouchers
    const q = search.trim().toLowerCase()
    return statusData.vouchers.filter(
      (v) =>
        (v.doc_code || "").toLowerCase().includes(q) ||
        (v.doc_no_formatted || String(v.doc_no || "")).toLowerCase().includes(q) ||
        (v.doc_date_formatted || "").toLowerCase().includes(q) ||
        String(v.batch_no || "").toLowerCase().includes(q) ||
        (v.company_code || "").toLowerCase().includes(q)
    )
  }, [statusData.vouchers, search])

  const totalPages = Math.max(1, Math.ceil(filteredVouchers.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedVouchers = useMemo(
    () => filteredVouchers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredVouchers, safePage]
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmOpen) {
        if (e.key === "Escape") {
          e.preventDefault()
          setConfirmOpen(false)
        }
        return
      }
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchStatus()
      } else if (e.key === "F10" && !clearing && statusData.pending_line_count > 0) {
        e.preventDefault()
        setConfirmOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [confirmOpen, clearing, statusData.pending_line_count, router, fetchStatus])

  const selectedCompanyLabel =
    companyCode === "ALL"
      ? "ทั้งหมดทุกบริษัท"
      : `${companyCode} — ${companies.find((c) => c.code === companyCode)?.name || companyCode}`

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2">
        <h1 className="text-sm font-bold text-foreground">
          ขั้นตอนของการห้ามแก้ไขข้อมูล
        </h1>
      </div>

      <div className="flex-1 min-h-0 flex flex-col gap-2.5 p-3 overflow-hidden">
        <Glp210LockDateSection
          currentLockDate={statusData.lock_date_dmy}
          lockDateInput={lockDateInput}
          onLockDateChange={(val) => {
            setLockDateInput(val)
            setLockDateError(false)
            setErrorMsg(null)
          }}
          savingLockDate={savingLockDate}
          hasError={lockDateError}
          onSaveLockDate={handleSaveLockDate}
        />

        {errorMsg && (
          <div className="shrink-0 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="shrink-0 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <Glp210ClearSection
          companies={companies}
          companyCode={companyCode}
          onCompanyChange={(code) => {
            setCompanyCode(code)
            setPage(1)
            setSuccessMsg(null)
          }}
          search={search}
          onSearchChange={(q) => {
            setSearch(q)
            setPage(1)
          }}
          loading={loading}
          onRefresh={fetchStatus}
          pendingVoucherCount={statusData.pending_voucher_count}
          pendingLineCount={statusData.pending_line_count}
          pendingDebit={statusData.pending_debit}
          pendingCredit={statusData.pending_credit}
          vouchers={pagedVouchers}
          totalFiltered={filteredVouchers.length}
          page={safePage}
          totalPages={totalPages}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      <footer className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>ระบบบัญชีแยกประเภทพร้อมใช้งาน</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="hidden sm:inline text-slate-500 text-[11px]">
            F5: รีเฟรช | F10: ล็อกและล้างแฟ้มรายวัน | F3: ออก
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={clearing || statusData.pending_line_count === 0}
            onClick={() => setConfirmOpen(true)}
            className="h-7 px-3.5 text-xs bg-rose-700 hover:bg-rose-800 text-white font-semibold"
          >
            <ShieldAlert className="h-3.5 w-3.5 mr-1.5" />
            {clearing ? "กำลังดำเนินการ..." : "ล็อกและล้างแฟ้มรายวัน (F10)"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/gl")}
            className="h-7 px-3 text-xs font-medium border-slate-300 dark:border-slate-700"
          >
            <LogOut className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
            ออก (F3)
          </Button>
        </div>
      </footer>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent showClose={false} className="max-w-md text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-400">
              ยืนยันการล็อกและล้างแฟ้มรายวัน
            </DialogTitle>
            <DialogDescription className="text-xs pt-1.5 space-y-1.5">
              <span className="block">
                ขอบเขตบริษัท: <strong>{selectedCompanyLabel}</strong>
              </span>
              <span className="block">
                จำนวนใบสำคัญรายวันที่จะถูกล็อก:{" "}
                <strong>{statusData.pending_voucher_count.toLocaleString("en-US")} ใบ</strong> (
                {statusData.pending_line_count.toLocaleString("en-US")} บรรทัด)
              </span>
              <span className="block text-amber-700 dark:text-amber-400 font-semibold">
                หลังจากดำเนินการ ใบสำคัญดังกล่าวจะไม่สามารถแก้ไขหรือยกเลิกได้อีก
                แต่ข้อมูลในสมุดรายวันประจำเดือนยังคงอยู่ครบถ้วนสำหรับดูข้อมูลและออกรายงาน
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={clearing}
              onClick={() => setConfirmOpen(false)}
              className="h-7 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={clearing}
              onClick={handleClearDaily}
              className="h-7 text-xs bg-rose-700 hover:bg-rose-800 text-white font-semibold"
            >
              {clearing ? "กำลังดำเนินการ..." : "ยืนยันล็อกและล้างแฟ้มรายวัน"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
