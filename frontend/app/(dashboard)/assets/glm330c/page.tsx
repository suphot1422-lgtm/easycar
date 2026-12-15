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
import { CheckCircle2, ArrowLeft, LogOut, Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { AssetPickerModal, ActiveAssetCandidate } from "../components/AssetPickerModal"
import { AssetVoucherGlStep, GlJournalLine } from "../components/AssetVoucherGlStep"
import { CustomerPickerModal } from "./CustomerPickerModal"
import { Glm330ListStep } from "./Glm330ListStep"
import { Glm330EntryStep } from "./Glm330EntryStep"
import { Glm330PrintModal } from "./Glm330PrintModal"
import { Glm330VoucherItem, Glm330DraftLine, getMonthDateRangeAS400 } from "./types"

const PAGE_SIZE = 10

export default function GLM330CPage() {
  const router = useRouter()
  const initRange = getMonthDateRangeAS400()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [filterBranch, setFilterBranch] = useState("")
  const [dateFrom, setDateFrom] = useState(initRange.dateFrom)
  const [dateTo, setDateTo] = useState(initRange.dateTo)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [vouchers, setVouchers] = useState<Glm330VoucherItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const [companies, setCompanies] = useState<{ code: string; name: string }[]>([])
  const [branches, setBranches] = useState<{ code: string; name: string }[]>([])
  const [accounts, setAccounts] = useState<{ code: string; name: string }[]>([])
  const [activeAssets, setActiveAssets] = useState<ActiveAssetCandidate[]>([])

  const [period, setPeriod] = useState(initRange.period)
  const [docDate, setDocDate] = useState(initRange.dateTo)
  const [customerCode, setCustomerCode] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [description, setDescription] = useState("")
  const [description1, setDescription1] = useState("")
  const [description2, setDescription2] = useState("")
  const [lines, setLines] = useState<Glm330DraftLine[]>([
    { barcode: "", asset_name: "", cost: 0, acc_dep: 0, nbv: 0, sale_price: 0 },
  ])
  const [glLines, setGlLines] = useState<GlJournalLine[]>([])
  const [nextDocNo, setNextDocNo] = useState<number>(0)

  const [pickerRowIdx, setPickerRowIdx] = useState<number | null>(null)
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false)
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
      const res = await fetch(`/api/v1/assets/glm330/vouchers?${q.toString()}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setVouchers(json.items || [])
      setTotal(json.total || 0)
    } catch (err) {
      console.error("Load glm330 vouchers error:", err)
      setVouchers([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, filterBranch, dateFrom, dateTo, search, page])

  const loadActiveAssets = useCallback(async () => {
    try {
      const q = new URLSearchParams({ company_code: companyCode, branch_code: branchCode, doc_date: docDate })
      const res = await fetch(`/api/v1/assets/glm330/assets?${q.toString()}`)
      if (!res.ok) return
      const json = await res.json()
      setCompanies(json.companies || [])
      setBranches(json.branches || [])
      setAccounts(json.accounts || [])
      setActiveAssets(json.items || [])
    } catch (err) {
      console.error("Load glm330 assets error:", err)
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
    const r = getMonthDateRangeAS400()
    setPeriod(r.period)
    setDocDate(r.dateTo)
    setCustomerCode("")
    setCustomerName("")
    setDescription("")
    setDescription1("")
    setDescription2("")
    setLines([{ barcode: "", asset_name: "", cost: 0, acc_dep: 0, nbv: 0, sale_price: 0 }])
    setGlLines([])
    setStep(2)
  }, [])

  const handleProceedToGl = async () => {
    setFormError(null)
    if (!customerCode.trim()) {
      setFormError("กรุณาเลือกรหัสผู้ซื้อ / ลูกค้า (F2)")
      return
    }
    const validLines = lines.filter((l) => l.barcode.trim())
    if (validLines.length === 0) {
      setFormError("กรุณาเลือกทรัพย์สินที่ต้องการขายอย่างน้อย 1 รายการ")
      return
    }
    setLoadingPreview(true)
    try {
      const res = await fetch("/api/v1/assets/glm330/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          period,
          doc_date: docDate,
          customer_code: customerCode.trim(),
          description,
          description1,
          description2,
          lines: validLines.map((l) => ({ barcode: l.barcode, sale_price: Number(l.sale_price) || 0 })),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        const det = json.detail
        setFormError(typeof det === "object" ? det.message : det || "ข้อมูลไม่ถูกต้อง")
        return
      }
      setNextDocNo(json.next_doc_no || 0)
      setGlLines(json.gl_lines || [])
      setStep(3)
    } catch (err: any) {
      setFormError(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setLoadingPreview(false)
    }
  }

  const handleSave = async () => {
    setFormError(null)
    setSaving(true)
    try {
      const validLines = lines.filter((l) => l.barcode.trim())
      const res = await fetch("/api/v1/assets/glm330/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          period,
          doc_date: docDate,
          customer_code: customerCode.trim(),
          description,
          description1,
          description2,
          lines: validLines.map((l) => ({ barcode: l.barcode, sale_price: Number(l.sale_price) || 0 })),
          gl_lines: glLines,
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
      setStep(1)
      loadVouchers()
      loadActiveAssets()
    } catch (err: any) {
      setFormError(`เกิดข้อผิดพลาดในการบันทึก: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleOpenVoucher = async (v: Glm330VoucherItem) => {
    try {
      const res = await fetch(`/api/v1/assets/glm330/vouchers/${v.doc_no}?company_code=${companyCode}&branch_code=${v.branch_code}`)
      if (!res.ok) return
      setSelectedVoucher(await res.json())
      setFormError(null)
      setPrintOpen(true)
    } catch (err) {
      console.error("Open glm330 voucher error:", err)
    }
  }

  const handleConfirmCancel = async () => {
    if (!selectedVoucher?.header) return
    setCancelling(true)
    try {
      const h = selectedVoucher.header
      const res = await fetch(`/api/v1/assets/glm330/vouchers/${h.doc_no}/cancel?company_code=${h.company_code}&branch_code=${h.branch_code}`, {
        method: "POST",
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.detail || "ยกเลิกไม่สำเร็จ")
      setCancelConfirmOpen(false)
      setPrintOpen(false)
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1" && step === 1) {
        e.preventDefault()
        handleStartNew()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (step > 1) setStep(1)
        else router.push("/assets")
      } else if (e.key === "F12") {
        e.preventDefault()
        if (customerPickerOpen) setCustomerPickerOpen(false)
        else if (pickerRowIdx !== null) setPickerRowIdx(null)
        else if (printOpen) setPrintOpen(false)
        else if (step === 3) setStep(2)
        else if (step === 2) setStep(1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [step, router, handleStartNew, pickerRowIdx, customerPickerOpen, printOpen])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5">
        <h1 className="text-sm font-bold text-foreground">บันทึก/แก้ไข การขายทรัพย์สินถาวร</h1>
        <p className="text-[11px] text-muted-foreground mt-0.5">จัดทำใบขายทรัพย์สิน คำนวณค่าเสื่อมสะสม ภาษีขาย 7% กำไร/ขาดทุน และลงบัญชีแยกประเภท</p>
      </div>
      <div className="shrink-0 bg-muted/30 border-b border-border px-4 py-1.5 flex items-center gap-1.5">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => {
              if (n === 1) setStep(1)
              else if (n === 2 && step >= 2) setStep(2)
              else if (n === 3 && glLines.length > 0) setStep(3)
            }}
            className={cn("px-3 py-1 rounded text-xs font-medium transition-colors", step === n ? "bg-card text-rose-700 border border-border shadow-xs font-bold" : "text-muted-foreground hover:text-foreground")}
          >
            {n === 1 ? "1. รายการใบขาย" : n === 2 ? "2. บันทึกข้อมูลการขาย" : "3. ตรวจสอบคู่บัญชี"}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">

      {toastMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 p-2.5 rounded-lg flex items-center gap-2 text-xs text-emerald-800 font-semibold">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}

      {step === 1 && (
        <Glm330ListStep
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
        <Glm330EntryStep
          companyCode={companyCode}
          companyName={companyName}
          branchCode={branchCode}
          onBranchChange={setBranchCode}
          branches={branches}
          period={period}
          onPeriodChange={setPeriod}
          docDate={docDate}
          onDocDateChange={setDocDate}
          customerCode={customerCode}
          customerName={customerName}
          onCustomerCodeChange={(c) => { setCustomerCode(c); setCustomerName("") }}
          onOpenCustomerPicker={() => setCustomerPickerOpen(true)}
          description={description}
          onDescriptionChange={setDescription}
          description1={description1}
          onDescription1Change={setDescription1}
          description2={description2}
          onDescription2Change={setDescription2}
          lines={lines}
          setLines={setLines}
          onOpenAssetPicker={setPickerRowIdx}
          loadingPreview={loadingPreview}
          formError={formError}
          onClearError={() => setFormError(null)}
          onBack={() => setStep(1)}
          onProceedToGl={handleProceedToGl}
        />
      )}

      {step === 3 && (
        <AssetVoucherGlStep
          title="ใบสำคัญขายทรัพย์สินถาวร"
          docNoLabel={`604-${nextDocNo || "ใหม่"}`}
          docDate={docDate}
          description={description}
          glLines={glLines}
          setGlLines={setGlLines}
          accounts={accounts}
          saving={saving}
          formError={formError}
          onBack={() => setStep(2)}
          onConfirmSave={handleSave}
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
                  ? { ...r, barcode: asset.barcode, asset_name: asset.asset_name, cost: asset.cost, acc_dep: asset.acc_dep, nbv: asset.nbv }
                  : r
              )
            )
            setFormError(null)
          }
        }}
      />

      <CustomerPickerModal
        open={customerPickerOpen}
        onOpenChange={setCustomerPickerOpen}
        onSelect={(c) => {
          setCustomerCode(c.code)
          setCustomerName(c.name)
          setFormError(null)
        }}
      />

      <Glm330PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        voucher={selectedVoucher}
        onRequestCancel={() => setCancelConfirmOpen(true)}
      />

      <Dialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <DialogContent showClose={false} className="max-w-md bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-700">ยืนยันการยกเลิกใบสำคัญขายทรัพย์สิน</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-600">
            ต้องการยกเลิกใบขายเลขที่ <strong className="font-mono">604-{selectedVoucher?.header?.doc_no}</strong> และคืนสถานะทรัพย์สินพร้อมลบลูกหนี้ ภาษีขาย และรายการบัญชีใช่หรือไม่?
          </p>
          {formError && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold">
              {formError}
            </div>
          )}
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
        <span className="text-xs text-slate-500">ระบบขายทรัพย์สินถาวรพร้อมใช้งาน</span>
        <div className="flex items-center gap-2">
          {step === 1 && (
            <Button type="button" size="sm" onClick={handleStartNew} className="h-8 px-3 text-xs bg-rose-700 text-white">
              <Plus className="h-3.5 w-3.5 mr-1" />
              เพิ่มเอกสาร (F1)
            </Button>
          )}
          {step > 1 && (
            <Button type="button" variant="outline" size="sm" onClick={() => (step === 3 ? setStep(2) : setStep(1))} className="h-8 px-3 text-xs">
              <ArrowLeft className="h-3.5 w-3.5 mr-1" />
              กลับ (F12)
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => (step > 1 ? setStep(1) : router.push("/assets"))} className="h-8 px-3 text-xs">
            <LogOut className="h-3.5 w-3.5 mr-1.5" />
            ออก (F3)
          </Button>
        </div>
      </footer>
    </div>
  )
}
