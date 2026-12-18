"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { CheckCircle2, ArrowLeft, LogOut, Plus, Printer, Save, XCircle } from "lucide-react"
import { AssetPickerModal, ActiveAssetCandidate } from "../components/AssetPickerModal"
import { GlJournalLine } from "../components/AssetVoucherGlStep"
import { AssetVoucherPrintModal } from "../components/AssetVoucherPrintModal"
import { Glm310ListStep } from "./Glm310ListStep"
import { Glm310EntryStep } from "./Glm310EntryStep"
import { Glm310VoucherItem, Glm310DraftLine, getMonthDateRangeAS400 } from "./types"

const PAGE_SIZE = 10

export default function GLM310CPage() {
  const router = useRouter()
  const initRange = getMonthDateRangeAS400()
  const [step, setStep] = useState<1 | 2>(1)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [filterBranch, setFilterBranch] = useState("")
  const [dateFrom, setDateFrom] = useState(initRange.dateFrom)
  const [dateTo, setDateTo] = useState(initRange.dateTo)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [vouchers, setVouchers] = useState<Glm310VoucherItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const [companies, setCompanies] = useState<{ code: string; name: string }[]>([])
  const [branches, setBranches] = useState<{ code: string; name: string }[]>([])
  const [departments, setDepartments] = useState<{ code: string; name: string }[]>([])
  const [accounts, setAccounts] = useState<{ code: string; name: string }[]>([])
  const [activeAssets, setActiveAssets] = useState<ActiveAssetCandidate[]>([])

  const [period, setPeriod] = useState(initRange.period)
  const [docDate, setDocDate] = useState(initRange.dateTo)
  const [description, setDescription] = useState("")
  const [lines, setLines] = useState<Glm310DraftLine[]>([
    { from_barcode: "", to_barcode: "", asset_name: "", cost: 0, acc_dep: 0, nbv: 0, to_branch: "01", to_dept: "00" },
  ])
  const [glLines, setGlLines] = useState<GlJournalLine[]>([])
  const [editingDocNo, setEditingDocNo] = useState<number | null>(null)
  const [editingStatus, setEditingStatus] = useState<"A" | "I">("A")

  const [pickerRowIdx, setPickerRowIdx] = useState<number | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const [printOpen, setPrintOpen] = useState(false)
  const [selectedVoucher, setSelectedVoucher] = useState<any | null>(null)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)

  const companyName = companies.find((c) => c.code === companyCode)?.name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"

  const loadVouchers = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams({
        company_code: companyCode,
        branch_code: filterBranch,
        date_from: dateFrom,
        date_to: dateTo,
        search,
        page: String(page),
        limit: String(PAGE_SIZE),
      })
      const res = await fetch(`/api/v1/assets/glm310/vouchers?${q.toString()}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setVouchers(json.items || [])
      setTotal(json.total || 0)
    } catch (err) {
      console.error("Load vouchers error:", err)
      setVouchers([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, filterBranch, dateFrom, dateTo, search, page])

  const loadActiveAssets = useCallback(async () => {
    try {
      const q = new URLSearchParams({ company_code: companyCode, branch_code: branchCode, doc_date: docDate, limit: "5000" })
      const res = await fetch(`/api/v1/assets/glm310/assets?${q.toString()}`)
      if (!res.ok) return
      const json = await res.json()
      setCompanies(json.companies || [])
      setBranches(json.branches || [])
      setDepartments(json.departments || [])
      setAccounts(json.accounts || [])
      setActiveAssets(json.items || [])
    } catch (err) {
      console.error("Load assets error:", err)
    }
  }, [companyCode, branchCode, docDate])

  useEffect(() => {
    loadVouchers()
  }, [loadVouchers])

  useEffect(() => {
    loadActiveAssets()
  }, [loadActiveAssets])

  const handleStartNew = useCallback(() => {
    setFormError(null)
    setEditingDocNo(null)
    setEditingStatus("A")
    setSelectedVoucher(null)
    const r = getMonthDateRangeAS400()
    setPeriod(r.period)
    setDocDate(r.dateTo)
    setDescription("")
    setLines([{ from_barcode: "", to_barcode: "", asset_name: "", cost: 0, acc_dep: 0, nbv: 0, to_branch: branchCode === "00" ? "01" : "00", to_dept: "00" }])
    setGlLines([])
    setStep(2)
  }, [branchCode])

  const handlePreviewGl = async (): Promise<GlJournalLine[] | null> => {
    setFormError(null)
    const validLines = lines.filter((l) => l.from_barcode.trim())
    if (validLines.length === 0) {
      setFormError("กรุณาเลือกทรัพย์สินที่ต้องการโอนย้ายอย่างน้อย 1 รายการ")
      return null
    }
    setLoadingPreview(true)
    try {
      const res = await fetch("/api/v1/assets/glm310/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          period,
          doc_date: docDate,
          description,
          lines: validLines.map((l) => ({ from_barcode: l.from_barcode, to_branch: l.to_branch, to_dept: l.to_dept })),
          ...(editingDocNo !== null ? { edit_doc_no: editingDocNo } : {}),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        const det = json.detail
        setFormError(typeof det === "object" ? det.message : det || "ข้อมูลไม่ถูกต้อง")
        return null
      }
      const nextGl = (json.gl_lines || []) as GlJournalLine[]
      setGlLines(nextGl)
      return nextGl
    } catch (err: any) {
      setFormError(`เกิดข้อผิดพลาด: ${err.message}`)
      return null
    } finally {
      setLoadingPreview(false)
    }
  }

  const handleSave = async () => {
    setFormError(null)
    const validLines = lines.filter((l) => l.from_barcode.trim())
    if (validLines.length === 0) {
      setFormError("กรุณาเลือกทรัพย์สินที่ต้องการโอนย้ายอย่างน้อย 1 รายการ")
      return
    }
    const finalGl = glLines.length > 0 ? glLines : await handlePreviewGl()
    if (!finalGl || finalGl.length === 0) return

    setSaving(true)
    try {
      const url = editingDocNo !== null
        ? `/api/v1/assets/glm310/vouchers/${editingDocNo}`
        : "/api/v1/assets/glm310/vouchers"
      const method = editingDocNo !== null ? "PUT" : "POST"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          period,
          doc_date: docDate,
          description,
          lines: validLines.map((l) => ({ from_barcode: l.from_barcode, to_branch: l.to_branch, to_dept: l.to_dept })),
          gl_lines: finalGl,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        const det = json.detail
        setFormError(typeof det === "object" ? det.message : det || "บันทึกไม่สำเร็จ")
        return
      }
      setToastMsg(json.message)
      setTimeout(() => setToastMsg(null), 5000)
      setEditingDocNo(null)
      setSelectedVoucher(null)
      setStep(1)
      loadVouchers()
      loadActiveAssets()
    } catch (err: any) {
      setFormError(`เกิดข้อผิดพลาดในการบันทึก: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleOpenVoucher = async (v: Glm310VoucherItem) => {
    try {
      const res = await fetch(`/api/v1/assets/glm310/vouchers/${v.doc_no}?company_code=${companyCode}&branch_code=${v.branch_code}`)
      if (!res.ok) return
      const json = await res.json()
      const hdr = json.header || {}
      setSelectedVoucher(json)
      setEditingDocNo(hdr.doc_no || v.doc_no)
      setEditingStatus(hdr.status === "I" ? "I" : "A")
      setBranchCode(hdr.branch_code || v.branch_code || "00")
      setPeriod(hdr.period || initRange.period)
      setDocDate(hdr.doc_date || initRange.dateTo)
      setDescription(hdr.description || "")
      setLines(
        (json.lines || []).length > 0
          ? json.lines.map((l: any) => ({
              from_barcode: l.from_barcode || "",
              to_barcode: l.to_barcode || "",
              asset_name: l.asset_name || "",
              cost: Number(l.cost) || 0,
              acc_dep: Number(l.acc_dep) || 0,
              nbv: Number(l.nbv) ?? Math.max(0, (Number(l.cost) || 0) - (Number(l.acc_dep) || 0)),
              to_branch: l.to_branch || "01",
              to_dept: l.to_dept || "00",
            }))
          : [{ from_barcode: "", to_barcode: "", asset_name: "", cost: 0, acc_dep: 0, nbv: 0, to_branch: "01", to_dept: "00" }]
      )
      setGlLines(json.gl_lines || [])
      setFormError(null)
      setStep(2)
    } catch (err) {
      console.error("Open voucher error:", err)
    }
  }

  const handleConfirmCancel = async () => {
    if (!selectedVoucher?.header) return
    setCancelling(true)
    try {
      const h = selectedVoucher.header
      const res = await fetch(`/api/v1/assets/glm310/vouchers/${h.doc_no}/cancel?company_code=${h.company_code}&branch_code=${h.branch_code}`, {
        method: "POST",
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.detail || "ยกเลิกไม่สำเร็จ")
      setCancelConfirmOpen(false)
      setPrintOpen(false)
      setEditingDocNo(null)
      setSelectedVoucher(null)
      setStep(1)
      setToastMsg(json.message)
      setTimeout(() => setToastMsg(null), 5000)
      loadVouchers()
      loadActiveAssets()
    } catch (err: any) {
      setFormError(err.message)
    } finally {
      setCancelling(false)
    }
  }

  const previewInputKey = lines
    .map((l) => `${l.from_barcode.trim()}|${l.to_branch}|${l.to_dept}`)
    .join(";;")

  useEffect(() => {
    if (step !== 2 || (editingDocNo !== null && editingStatus !== "A")) return
    const validLines = previewInputKey
      .split(";;")
      .map((s) => {
        const [from_barcode, to_branch, to_dept] = s.split("|")
        return { from_barcode: from_barcode || "", to_branch: to_branch || "", to_dept: to_dept || "" }
      })
      .filter((l) => l.from_barcode.length > 0 && l.to_branch && l.to_dept)
    if (validLines.length === 0) return

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/v1/assets/glm310/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            company_code: companyCode,
            branch_code: branchCode,
            period,
            doc_date: docDate,
            description: "",
            lines: validLines,
            ...(editingDocNo !== null ? { edit_doc_no: editingDocNo } : {}),
          }),
        })
        if (!res.ok) return
        const json = await res.json()
        const byFrom = new Map<string, any>(
          ((json.lines || []) as any[]).map((pl) => [String(pl.from_barcode || "").trim(), pl])
        )
        setLines((prev) => {
          let changed = false
          const next = prev.map((row) => {
            const pl = byFrom.get(row.from_barcode.trim())
            if (!pl) return row
            const nextBarcode = String(pl.to_barcode || "")
            const nextName = String(pl.asset_name || row.asset_name || "")
            const nextCost = Number(pl.cost) || 0
            const nextDep = Number(pl.acc_dep) || 0
            const nextNbv = Number(pl.nbv) || 0
            if (
              (row.to_barcode || "") === nextBarcode &&
              row.asset_name === nextName &&
              Number(row.cost || 0) === nextCost &&
              Number(row.acc_dep || 0) === nextDep &&
              Number(row.nbv || 0) === nextNbv
            ) {
              return row
            }
            changed = true
            return { ...row, to_barcode: nextBarcode, asset_name: nextName, cost: nextCost, acc_dep: nextDep, nbv: nextNbv }
          })
          return changed ? next : prev
        })
      } catch {
        // Silent on background preview abort/network/validation errors
      }
    }, 150)

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [step, editingDocNo, editingStatus, companyCode, branchCode, period, docDate, previewInputKey])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1" && step === 1) {
        e.preventDefault()
        handleStartNew()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (step > 1) {
          setEditingDocNo(null)
          setSelectedVoucher(null)
          setStep(1)
        } else router.push("/assets")
      } else if (e.key === "F12") {
        e.preventDefault()
        if (pickerRowIdx !== null) setPickerRowIdx(null)
        else if (printOpen) setPrintOpen(false)
        else if (step === 2) {
          setEditingDocNo(null)
          setSelectedVoucher(null)
          setStep(1)
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [step, router, handleStartNew, pickerRowIdx, printOpen])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5">
        <h1 className="text-sm font-bold text-foreground">บันทึก/แก้ไข การโอนทรัพย์สินระหว่างสาขา</h1>
        <p className="text-[11px] text-muted-foreground mt-0.5">จัดการใบสำคัญโอนทรัพย์สิน คำนวณค่าเสื่อมราคาตัดงวด และผ่านรายการบัญชีแยกประเภท</p>
      </div>
      <div className="flex-1 min-h-0 p-3 flex flex-col overflow-hidden gap-2.5">

      {toastMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 p-2.5 rounded-lg flex items-center gap-2 text-xs text-emerald-800 font-semibold">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}

      {step === 1 && (
        <Glm310ListStep
          companyCode={companyCode}
          onCompanyChange={(c) => { setCompanyCode(c); setPage(1) }}
          companies={companies}
          branchCode={filterBranch}
          onBranchChange={(b) => { setFilterBranch(b); setPage(1) }}
          branches={branches}
          dateFrom={dateFrom}
          onDateFromChange={(d) => { setDateFrom(d); setPage(1) }}
          dateTo={dateTo}
          onDateToChange={(d) => { setDateTo(d); setPage(1) }}
          search={search}
          onSearchChange={(s) => { setSearch(s); setPage(1) }}
          vouchers={vouchers}
          total={total}
          loading={loading}
          page={page}
          totalPages={totalPages}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          onRefresh={loadVouchers}
          onNewVoucher={handleStartNew}
          onOpenVoucher={handleOpenVoucher}
        />
      )}

      {step === 2 && (
        <Glm310EntryStep
          companyCode={companyCode}
          companyName={companyName}
          branchCode={branchCode}
          onBranchChange={(b) => { setBranchCode(b); setGlLines([]) }}
          branches={branches}
          departments={departments}
          period={period}
          onPeriodChange={setPeriod}
          docDate={docDate}
          onDocDateChange={(d) => { setDocDate(d); setGlLines([]) }}
          description={description}
          onDescriptionChange={setDescription}
          lines={lines}
          setLines={setLines}
          glLines={glLines}
          setGlLines={setGlLines}
          accounts={accounts}
          onOpenAssetPicker={setPickerRowIdx}
          onAutoPreviewGl={handlePreviewGl}
          loadingPreview={loadingPreview}
          formError={formError}
          onClearError={() => setFormError(null)}
          editingDocNo={editingDocNo}
          editingStatus={editingStatus}
          readOnly={editingDocNo !== null && editingStatus !== "A"}
          readOnlyReason={editingDocNo !== null && editingStatus !== "A" ? "เอกสารนี้ถูกยกเลิกแล้ว (แสดงข้อมูลแบบดูอย่างเดียว)" : null}
        />
      )}
      </div>

      <AssetPickerModal
        open={pickerRowIdx !== null}
        onOpenChange={(o) => !o && setPickerRowIdx(null)}
        assets={activeAssets}
        onSelect={(asset) => {
          if (pickerRowIdx !== null) {
            setLines((prev) =>
              prev.map((r, i) =>
                i === pickerRowIdx
                  ? { ...r, from_barcode: asset.barcode, to_barcode: "", asset_name: asset.asset_name, cost: asset.cost, acc_dep: asset.acc_dep, nbv: asset.nbv }
                  : r
              )
            )
            setGlLines([])
            setFormError(null)
          }
        }}
      />

      <AssetVoucherPrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        title="ใบสำคัญโอนย้ายทรัพย์สินระหว่างสาขา"
        voucher={selectedVoucher}
        mode="transfer"
        onRequestCancel={() => setCancelConfirmOpen(true)}
      />

      <Dialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <DialogContent showClose={false} className="max-w-md bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-700">ยืนยันการยกเลิกใบสำคัญโอนทรัพย์สิน</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-600">
            ต้องการยกเลิกใบโอนเลขที่ <strong className="font-mono">{selectedVoucher?.header?.doc_no}</strong> และคืนสถานะทรัพย์สินพร้อมลบรายการบัญชีใช่หรือไม่?
          </p>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setCancelConfirmOpen(false)} className="h-8 text-xs">
              ไม่ใช่
            </Button>
            <Button type="button" size="sm" disabled={cancelling} onClick={handleConfirmCancel} className="h-8 text-xs bg-rose-600 text-white">
              {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิก"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <footer className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">ระบบโอนย้ายทรัพย์สินระหว่างสาขาพร้อมใช้งาน</span>
        <div className="flex items-center gap-2">
          {step === 1 && (
            <Button type="button" size="sm" onClick={handleStartNew} className="h-8 px-3 text-xs bg-rose-700 text-white">
              <Plus className="h-3.5 w-3.5 mr-1" />
              เพิ่มเอกสาร (F1)
            </Button>
          )}
          {step === 2 && (
            <>
              {editingDocNo !== null && (
                <>
                  <Button type="button" variant="outline" size="sm" onClick={() => setPrintOpen(true)} className="h-8 px-3 text-xs">
                    <Printer className="h-3.5 w-3.5 mr-1.5" />
                    พิมพ์ใบสำคัญ
                  </Button>
                  {editingStatus === "A" && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setCancelConfirmOpen(true)} className="h-8 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50">
                      <XCircle className="h-3.5 w-3.5 mr-1.5" />
                      ยกเลิกเอกสาร
                    </Button>
                  )}
                </>
              )}
              {!(editingDocNo !== null && editingStatus !== "A") && (
                <Button type="button" size="sm" onClick={handleSave} disabled={saving || loadingPreview} className="h-8 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                  <Save className="h-3.5 w-3.5 mr-1.5" />
                  {saving || loadingPreview ? "กำลังบันทึก..." : editingDocNo !== null ? "บันทึกแก้ไข (Enter)" : "บันทึกข้อมูล (Enter)"}
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" onClick={() => { setEditingDocNo(null); setSelectedVoucher(null); setStep(1) }} className="h-8 px-3 text-xs">
                <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                กลับ (F12)
              </Button>
            </>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => { if (step > 1) { setEditingDocNo(null); setSelectedVoucher(null); setStep(1) } else router.push("/assets") }} className="h-8 px-3 text-xs">
            <LogOut className="h-3.5 w-3.5 mr-1.5" />
            ออก (F3)
          </Button>
        </div>
      </footer>
    </div>
  )
}
