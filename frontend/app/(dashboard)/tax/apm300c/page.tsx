"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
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
import {
  ArrowLeftRight,
  CheckCircle2,
  FileCheck,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  Check,
} from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import { Apm300HeaderCard } from "./Apm300HeaderCard"
import { Apm300InvoicePanel } from "./Apm300InvoicePanel"
import { ConfirmConvertModal, ConfirmRestoreModal, VendorLookupModal } from "./Apm300Modals"
import type {
  Apm300Meta,
  Apm300Mode,
  ConvertPreviewData,
  DeliveryItem,
  VendorInfo,
  VendorSummary,
} from "./types"

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export default function APM300CPage() {
  const router = useRouter()

  const [meta, setMeta] = useState<Apm300Meta | null>(null)
  const [mode, setMode] = useState<Apm300Mode>("NEW")
  const [processDate, setProcessDate] = useState("")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [editYear, setEditYear] = useState("")

  const [vendorCodeInput, setVendorCodeInput] = useState("")
  const [selectedVendor, setSelectedVendor] = useState<VendorInfo | null>(null)
  const [tableSearch, setTableSearch] = useState("")

  const [deliveries, setDeliveries] = useState<DeliveryItem[]>([])
  const [vendorSummaries, setVendorSummaries] = useState<VendorSummary[]>([])
  const [loading, setLoading] = useState(true)

  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [invoiceNo, setInvoiceNo] = useState("")
  const [invoiceDate, setInvoiceDate] = useState("")
  const [actualVat, setActualVat] = useState<number>(0)
  const [postBranchCode, setPostBranchCode] = useState("00")
  const [postDepartmentCode, setPostDepartmentCode] = useState("00")
  const [toVendor, setToVendor] = useState<VendorInfo | null>(null)

  const [formError, setFormError] = useState("")
  const [errorField, setErrorField] = useState("")
  const [successMessage, setSuccessMessage] = useState("")

  const [vendorModalOpen, setVendorModalOpen] = useState(false)
  const [toVendorModalOpen, setToVendorModalOpen] = useState(false)
  const [previewData, setPreviewData] = useState<ConvertPreviewData | null>(null)
  const [confirmConvertOpen, setConfirmConvertOpen] = useState(false)
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const clearError = () => {
    setFormError("")
    setErrorField("")
  }

  // โหลดข้อมูลตั้งต้นของระบบ (วันปิดงวด บริษัท สาขา แผนก)
  const fetchMeta = useCallback(async (cmp: string) => {
    try {
      const res = await fetch(`/api/v1/tax/apm300c/meta?company_code=${encodeURIComponent(cmp)}`)
      if (res.ok) {
        const json: Apm300Meta = await res.json()
        setMeta(json)
        setProcessDate((prev) => prev || json.today_dmy || "")
        setInvoiceDate((prev) => prev || json.today_dmy || "")
        setEditYear((prev) => prev || String(json.current_year || 26).padStart(2, "0"))
        if (json.branches?.length && !json.branches.some((b) => b.code === branchCode)) {
          setBranchCode(json.branches[0].code)
          setPostBranchCode(json.branches[0].code)
        }
      }
    } catch {
      // ignore meta error
    }
  }, [branchCode])

  useEffect(() => {
    fetchMeta(companyCode)
  }, [companyCode, fetchMeta])

  // โหลดรายการใบส่งของ หรือรายชื่อผู้จำหน่ายค้างเปลี่ยน
  const fetchDeliveries = useCallback(
    async (vCode: string, curMode: Apm300Mode, curYear: string) => {
      setLoading(true)
      clearError()
      try {
        const params = new URLSearchParams({
          company_code: companyCode,
          branch_code: branchCode,
          vendor_code: vCode,
          mode: curMode,
        })
        if (curMode === "EDIT" && curYear) {
          params.set("year", String(parseInt(curYear, 10) || 0))
        }
        const res = await fetch(`/api/v1/tax/apm300c/deliveries?${params.toString()}`)
        const json = await res.json()
        if (!res.ok) {
          const detail = json?.detail
          setFormError(detail?.message || "ไม่พบข้อมูลผู้จำหน่ายที่ระบุ")
          setErrorField(detail?.field || "vendor_code")
          setDeliveries([])
          return
        }
        setDeliveries(json.items || [])
        setVendorSummaries(json.vendor_summaries || [])
        if (json.vendor) {
          setSelectedVendor(json.vendor)
          setToVendor(json.vendor)
          setVendorCodeInput(json.vendor.vendor_code)
        }
        setSelectedKeys([])
      } catch {
        setFormError("ไม่สามารถเชื่อมต่อข้อมูลใบส่งของได้")
      } finally {
        setLoading(false)
      }
    },
    [companyCode, branchCode]
  )

  useEffect(() => {
    const vCode = selectedVendor?.vendor_code || ""
    fetchDeliveries(vCode, mode, editYear)
  }, [companyCode, branchCode, mode, editYear, selectedVendor?.vendor_code, fetchDeliveries])

  const selectedItems = useMemo(() => {
    const set = new Set(selectedKeys)
    return deliveries.filter((d) => set.has(d.row_key))
  }, [deliveries, selectedKeys])

  const selectedAmount = useMemo(
    () => round2(selectedItems.reduce((s, r) => s + r.balance_amount, 0)),
    [selectedItems]
  )
  const selectedVat = useMemo(
    () => round2(selectedItems.reduce((s, r) => s + r.vat_amount, 0)),
    [selectedItems]
  )

  // ซิงค์ค่าตั้งต้นเมื่อมีการเลือก/เปลี่ยนแถวใบส่งของ
  useEffect(() => {
    setActualVat(selectedVat)
    if (selectedItems.length > 0) {
      setPostBranchCode(selectedItems[0].branch_code || branchCode)
      setPostDepartmentCode(selectedItems[0].department_code || "00")
      if (!invoiceDate && meta?.today_dmy) {
        setInvoiceDate(meta.today_dmy)
      }
    }
  }, [selectedItems, selectedVat, branchCode, invoiceDate, meta?.today_dmy])

  const filteredDeliveries = useMemo(() => {
    const q = tableSearch.trim().toLowerCase()
    if (!q) return deliveries
    return deliveries.filter(
      (d) =>
        d.delivery_no.toLowerCase().includes(q) ||
        String(d.ref_voucher_no || "").includes(q) ||
        (d.linked_invoice_no || "").toLowerCase().includes(q)
    )
  }, [deliveries, tableSearch])

  const filteredVendorSummaries = useMemo(() => {
    const q = tableSearch.trim().toLowerCase()
    if (!q) return vendorSummaries
    return vendorSummaries.filter(
      (v) => v.vendor_code.toLowerCase().includes(q) || v.vendor_name.toLowerCase().includes(q)
    )
  }, [vendorSummaries, tableSearch])

  const toggleRow = (key: string) => {
    clearError()
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
  }

  const toggleAllVisible = () => {
    clearError()
    const visibleKeys = filteredDeliveries.map((d) => d.row_key)
    const allChecked = visibleKeys.length > 0 && visibleKeys.every((k) => selectedKeys.includes(k))
    if (allChecked) {
      setSelectedKeys((prev) => prev.filter((k) => !visibleKeys.includes(k)))
    } else {
      setSelectedKeys((prev) => Array.from(new Set([...prev, ...visibleKeys])))
    }
  }

  const handleSelectVendor = (v: VendorInfo) => {
    clearError()
    setSuccessMessage("")
    setSelectedVendor(v)
    setToVendor(v)
    setVendorCodeInput(v.vendor_code)
    setTableSearch("")
    setInvoiceNo("")
  }

  const handleClearVendor = () => {
    clearError()
    setSelectedVendor(null)
    setToVendor(null)
    setVendorCodeInput("")
    setSelectedKeys([])
    setInvoiceNo("")
    setTableSearch("")
  }

  const handlePreviewConvert = useCallback(async () => {
    if (!selectedVendor || selectedKeys.length === 0) {
      setFormError("กรุณาเลือกรายการใบส่งของอย่างน้อย 1 รายการ")
      setErrorField("selected_keys")
      return
    }
    clearError()
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/tax/apm300c/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          vendor_code: selectedVendor.vendor_code,
          process_date: processDate,
          selected_keys: selectedKeys,
          invoice_no: invoiceNo.trim(),
          invoice_date: invoiceDate,
          actual_vat: actualVat,
          post_branch_code: postBranchCode,
          post_department_code: postDepartmentCode,
          to_vendor_code: toVendor?.vendor_code || selectedVendor.vendor_code,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        const detail = json?.detail
        setFormError(detail?.message || "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง")
        setErrorField(detail?.field || "")
        return
      }
      setPreviewData(json)
      setConfirmConvertOpen(true)
    } catch {
      setFormError("ไม่สามารถตรวจสอบข้อมูลได้")
    } finally {
      setSubmitting(false)
    }
  }, [
    selectedVendor,
    selectedKeys,
    companyCode,
    branchCode,
    processDate,
    invoiceNo,
    invoiceDate,
    actualVat,
    postBranchCode,
    postDepartmentCode,
    toVendor,
  ])

  const handleConfirmConvert = useCallback(async () => {
    if (!selectedVendor || !previewData) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/tax/apm300c/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          vendor_code: selectedVendor.vendor_code,
          process_date: processDate,
          selected_keys: selectedKeys,
          invoice_no: invoiceNo.trim(),
          invoice_date: invoiceDate,
          actual_vat: actualVat,
          post_branch_code: postBranchCode,
          post_department_code: postDepartmentCode,
          to_vendor_code: toVendor?.vendor_code || selectedVendor.vendor_code,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        const detail = json?.detail
        setConfirmConvertOpen(false)
        setFormError(detail?.message || "ไม่สามารถบันทึกข้อมูลได้")
        setErrorField(detail?.field || "")
        return
      }
      setConfirmConvertOpen(false)
      setPreviewData(null)
      setInvoiceNo("")
      setSelectedKeys([])
      setSuccessMessage(json.message || "บันทึกเปลี่ยนใบแจ้งหนี้เป็นใบกำกับภาษีสำเร็จ")
      fetchDeliveries(selectedVendor.vendor_code, mode, editYear)
      setTimeout(() => setSuccessMessage(""), 5000)
    } catch {
      setConfirmConvertOpen(false)
      setFormError("เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSubmitting(false)
    }
  }, [
    selectedVendor,
    previewData,
    companyCode,
    branchCode,
    processDate,
    selectedKeys,
    invoiceNo,
    invoiceDate,
    actualVat,
    postBranchCode,
    postDepartmentCode,
    toVendor,
    fetchDeliveries,
    mode,
    editYear,
  ])

  const handleConfirmRestore = useCallback(async () => {
    if (!selectedVendor || selectedKeys.length === 0) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/tax/apm300c/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          vendor_code: selectedVendor.vendor_code,
          selected_keys: selectedKeys,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        const detail = json?.detail
        setConfirmRestoreOpen(false)
        setFormError(detail?.message || "ไม่สามารถคืนสถานะได้")
        setErrorField(detail?.field || "")
        return
      }
      setConfirmRestoreOpen(false)
      setSelectedKeys([])
      setSuccessMessage(json.message || "คืนสถานะใบแจ้งหนี้สำเร็จ")
      fetchDeliveries(selectedVendor.vendor_code, mode, editYear)
      setTimeout(() => setSuccessMessage(""), 5000)
    } catch {
      setConfirmRestoreOpen(false)
      setFormError("เกิดข้อผิดพลาดในการคืนสถานะ")
    } finally {
      setSubmitting(false)
    }
  }, [selectedVendor, selectedKeys, companyCode, branchCode, fetchDeliveries, mode, editYear])

  // คีย์บอร์ดลัดครบทุกปุ่มตามต้นฉบับ
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/tax")
        return
      }
      if (e.key === "F2" || e.key === "F4") {
        e.preventDefault()
        setVendorModalOpen(true)
        return
      }
      if (e.key === "F5") {
        e.preventDefault()
        clearError()
        setMode((prev) => (prev === "NEW" ? "EDIT" : "NEW"))
        setSelectedKeys([])
        return
      }
      if (e.key === "F12") {
        e.preventDefault()
        if (confirmConvertOpen) setConfirmConvertOpen(false)
        else if (confirmRestoreOpen) setConfirmRestoreOpen(false)
        else if (vendorModalOpen) setVendorModalOpen(false)
        else if (toVendorModalOpen) setToVendorModalOpen(false)
        else if (selectedKeys.length > 0) setSelectedKeys([])
        else if (mode === "EDIT") setMode("NEW")
        else if (selectedVendor) handleClearVendor()
        return
      }
      if (e.key === "F1" && confirmRestoreOpen && !submitting) {
        e.preventDefault()
        handleConfirmRestore()
        return
      }
      if (e.key === "Enter" && confirmConvertOpen && !submitting) {
        e.preventDefault()
        handleConfirmConvert()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    router,
    confirmConvertOpen,
    confirmRestoreOpen,
    vendorModalOpen,
    toVendorModalOpen,
    selectedKeys.length,
    mode,
    selectedVendor,
    submitting,
    handleConfirmRestore,
    handleConfirmConvert,
  ])

  const allVisibleChecked =
    filteredDeliveries.length > 0 && filteredDeliveries.every((d) => selectedKeys.includes(d.row_key))

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* ส่วนหัวโปรแกรมสะอาด ภาษาไทยล้วน ไม่มีปุ่มบนหัวหน้าจอ */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              "p-1.5 rounded-md",
              mode === "EDIT"
                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-600"
                : "bg-rose-50 dark:bg-rose-950/40 text-rose-600"
            )}
          >
            <ArrowLeftRight className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                เปลี่ยนสถานะใบแจ้งหนี้เป็นใบกำกับภาษี
              </h1>
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px] font-bold px-2 py-0 h-5",
                  mode === "EDIT"
                    ? "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                    : "border-rose-300 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                )}
              >
                {mode === "EDIT" ? "โหมดแก้ไข / คืนสถานะ" : "โหมดบันทึกใหม่"}
              </Badge>
            </div>
            <p className="text-[11px] text-slate-500">
              {mode === "EDIT"
                ? "เลือกรายการที่เปลี่ยนเป็นใบกำกับภาษีแล้วเพื่อคืนสถานะกลับเป็นใบแจ้งหนี้"
                : selectedVendor
                  ? "เลือกรายการใบส่งของอย่างน้อย 1 รายการ (สามารถรวมหลายใบเป็นใบกำกับภาษี 1 ฉบับได้)"
                  : "เลือกผู้จำหน่าย / เจ้าหนี้ที่มีใบส่งของรอเปลี่ยนด้านล่าง หรือกดค้นหาเพื่อระบุรหัสเจ้าหนี้"}
            </p>
          </div>
        </div>
      </div>

      {/* การ์ดส่วนที่ 1: เงื่อนไขและข้อมูลหัวเอกสาร (Inline Horizontal) */}
      <Apm300HeaderCard
        meta={meta}
        mode={mode}
        processDate={processDate}
        onProcessDateChange={(v) => {
          clearError()
          setProcessDate(v)
        }}
        companyCode={companyCode}
        onCompanyChange={(v) => {
          clearError()
          setCompanyCode(v)
          setSelectedVendor(null)
          setToVendor(null)
          setVendorCodeInput("")
          setSelectedKeys([])
        }}
        branchCode={branchCode}
        onBranchChange={(v) => {
          clearError()
          setBranchCode(v)
          setPostBranchCode(v)
          setSelectedKeys([])
        }}
        editYear={editYear}
        onEditYearChange={setEditYear}
        vendorCodeInput={vendorCodeInput}
        onVendorCodeInputChange={(v) => {
          clearError()
          setVendorCodeInput(v)
        }}
        onVendorCodeSubmit={() => {
          if (vendorCodeInput.trim()) {
            fetchDeliveries(vendorCodeInput.trim(), mode, editYear)
          }
        }}
        selectedVendor={selectedVendor}
        onOpenVendorSearch={() => setVendorModalOpen(true)}
        onClearVendor={handleClearVendor}
        tableSearch={tableSearch}
        onTableSearchChange={setTableSearch}
        formError={formError}
        errorField={errorField}
      />

      {/* แถบแจ้งเตือนสำเร็จ */}
      {successMessage && (
        <div className="shrink-0 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800 px-4 py-1.5 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* พื้นที่ตารางข้อมูล (Scroll เฉพาะภายในตารางเท่านั้น) */}
      <div className="flex-1 min-h-0 overflow-auto bg-card">
        {!selectedVendor ? (
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10 border-b border-border">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-12 text-center text-xs font-bold py-1.5">#</TableHead>
                <TableHead className="w-28 text-center text-xs font-bold py-1.5">รหัสผู้จำหน่าย</TableHead>
                <TableHead className="text-xs font-bold py-1.5">ชื่อผู้จำหน่าย / เจ้าหนี้</TableHead>
                <TableHead className="w-24 text-center text-xs font-bold py-1.5">สาขาเจ้าหนี้</TableHead>
                <TableHead className="w-28 text-right text-xs font-bold py-1.5">
                  {mode === "EDIT" ? "เปลี่ยนแล้ว (ใบ)" : "รอเปลี่ยน (ใบ)"}
                </TableHead>
                <TableHead className="w-36 text-right text-xs font-bold py-1.5">ยอดเงินตามเอกสาร</TableHead>
                <TableHead className="w-36 text-right text-xs font-bold py-1.5">ยอดคงเหลือ</TableHead>
                <TableHead className="w-24 text-center text-xs font-bold py-1.5">การจัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-44 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดรายชื่อผู้จำหน่าย...
                  </TableCell>
                </TableRow>
              ) : filteredVendorSummaries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-44 text-center text-slate-400">
                    {mode === "EDIT"
                      ? `ไม่พบรายการที่เปลี่ยนเป็นใบกำกับภาษีแล้วในปี ${editYear || "-"}`
                      : "ไม่พบผู้จำหน่ายที่มีใบส่งของรอเปลี่ยนเป็นใบกำกับภาษีในสาขานี้"}
                  </TableCell>
                </TableRow>
              ) : (
                filteredVendorSummaries.map((v, idx) => (
                  <TableRow
                    key={v.vendor_code}
                    onDoubleClick={() => handleSelectVendor(v)}
                    className="h-8 cursor-pointer hover:bg-blue-50/70 dark:hover:bg-slate-800/60"
                  >
                    <TableCell className="text-center font-mono text-slate-400 py-1">{idx + 1}</TableCell>
                    <TableCell className="text-center font-mono font-bold text-slate-800 dark:text-slate-100 py-1">
                      {v.vendor_code}
                    </TableCell>
                    <TableCell className="font-medium py-1">{v.vendor_name}</TableCell>
                    <TableCell className="text-center font-mono text-slate-500 py-1">{v.branch_no}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-rose-600 py-1">
                      {v.pending_count}
                    </TableCell>
                    <TableCell className="text-right font-mono py-1">{formatCurrency(v.total_amount)}</TableCell>
                    <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1">
                      {formatCurrency(v.total_balance)}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleSelectVendor(v)}
                        className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                      >
                        <Check className="w-3 h-3" />
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        ) : (
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10 border-b border-border">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10 text-center py-1.5">
                  <input
                    type="checkbox"
                    checked={allVisibleChecked}
                    onChange={toggleAllVisible}
                    className="h-3.5 w-3.5 accent-rose-600 cursor-pointer"
                    aria-label="เลือกทั้งหมด"
                  />
                </TableHead>
                <TableHead className="w-14 text-center text-xs font-bold py-1.5">สาขา</TableHead>
                <TableHead className="w-14 text-center text-xs font-bold py-1.5">แผนก</TableHead>
                <TableHead className="text-xs font-bold py-1.5">เลขที่ใบส่งของ</TableHead>
                <TableHead className="w-24 text-center text-xs font-bold py-1.5">วันที่เอกสาร</TableHead>
                <TableHead className="w-32 text-right text-xs font-bold py-1.5">ยอดเงิน</TableHead>
                <TableHead className="w-32 text-right text-xs font-bold py-1.5">ยอดคงเหลือ</TableHead>
                <TableHead className="w-28 text-right text-xs font-bold py-1.5">ภาษีมูลค่าเพิ่ม</TableHead>
                <TableHead className="w-24 text-center text-xs font-bold py-1.5">เลขที่ใบรับ</TableHead>
                {mode === "EDIT" && (
                  <TableHead className="w-36 text-xs font-bold py-1.5">เลขที่ใบกำกับที่ออก</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={mode === "EDIT" ? 10 : 9} className="h-44 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังดึงข้อมูลรายการใบส่งของ...
                  </TableCell>
                </TableRow>
              ) : filteredDeliveries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={mode === "EDIT" ? 10 : 9} className="h-44 text-center text-slate-400">
                    {mode === "EDIT"
                      ? `ไม่พบรายการใบส่งของที่เปลี่ยนเป็นใบกำกับภาษีแล้วในปี ${editYear || "-"}`
                      : "ไม่พบรายการใบส่งของรอเปลี่ยนเป็นใบกำกับภาษีสำหรับผู้จำหน่ายรายนี้"}
                  </TableCell>
                </TableRow>
              ) : (
                filteredDeliveries.map((item) => {
                  const checked = selectedKeys.includes(item.row_key)
                  return (
                    <TableRow
                      key={item.row_key}
                      onClick={() => toggleRow(item.row_key)}
                      className={cn(
                        "h-8 cursor-pointer select-none transition-colors border-b",
                        checked
                          ? "bg-rose-50/90 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-100/80"
                          : "hover:bg-blue-50/60 dark:hover:bg-slate-800/50"
                      )}
                    >
                      <TableCell className="text-center py-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRow(item.row_key)}
                          className="h-3.5 w-3.5 accent-rose-600 cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">{item.branch_code}</TableCell>
                      <TableCell className="text-center font-mono py-1">{item.department_code}</TableCell>
                      <TableCell className={cn("font-mono font-bold py-1", checked ? "text-rose-700 dark:text-rose-300" : "text-slate-900 dark:text-slate-100")}>
                        {item.delivery_no}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">{item.delivery_date}</TableCell>
                      <TableCell className="text-right font-mono py-1">{formatCurrency(item.amount)}</TableCell>
                      <TableCell className="text-right font-mono py-1">{formatCurrency(item.balance_amount)}</TableCell>
                      <TableCell className={cn("text-right font-mono py-1", checked ? "text-rose-700" : "text-rose-600")}>
                        {formatCurrency(item.vat_amount)}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">
                        {item.ref_voucher_no > 0 ? String(item.ref_voucher_no) : "-"}
                      </TableCell>
                      {mode === "EDIT" && (
                        <TableCell className="font-mono text-blue-700 dark:text-blue-400 py-1">
                          {item.linked_invoice_no || "-"}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {/* พาเนลล่างบันทึกใบกำกับภาษี (แสดงเมื่อเลือกใบส่งของในโหมดบันทึกใหม่) */}
      {mode === "NEW" && selectedVendor && selectedItems.length > 0 && (
        <Apm300InvoicePanel
          selectedCount={selectedItems.length}
          invoiceNo={invoiceNo}
          onInvoiceNoChange={(v) => {
            clearError()
            setInvoiceNo(v)
          }}
          invoiceDate={invoiceDate}
          onInvoiceDateChange={(v) => {
            clearError()
            setInvoiceDate(v)
          }}
          amount={selectedAmount}
          vatAmount={selectedVat}
          actualVat={actualVat}
          onActualVatChange={(v) => {
            clearError()
            setActualVat(v)
          }}
          postBranchCode={postBranchCode}
          onPostBranchChange={(v) => {
            clearError()
            setPostBranchCode(v)
          }}
          postDepartmentCode={postDepartmentCode}
          onPostDepartmentChange={(v) => {
            clearError()
            setPostDepartmentCode(v)
          }}
          branches={meta?.branches || []}
          departments={meta?.departments || []}
          toVendor={toVendor}
          onOpenToVendorSearch={() => setToVendorModalOpen(true)}
          errorField={errorField}
          nextDocNoPreview={previewData?.next_doc_no || null}
        />
      )}

      {/* แถบ Footer ตรึงขอบล่าง 100% */}
      <div className="shrink-0 border-t border-border bg-muted/5 px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-xs select-none">
        {/* ซ้าย: สรุปจำนวนและยอดเงินที่เลือก */}
        <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-400">
          {selectedVendor ? (
            <>
              <span>
                รายการทั้งหมด:{" "}
                <strong className="font-mono text-slate-900 dark:text-slate-100">{filteredDeliveries.length}</strong> ฉบับ
              </span>
              <div className="h-3 w-px bg-slate-300 dark:bg-slate-700" />
              <span>
                เลือกแล้ว:{" "}
                <strong className="font-mono text-rose-600">{selectedItems.length}</strong> ฉบับ
              </span>
              {selectedItems.length > 0 && (
                <>
                  <div className="h-3 w-px bg-slate-300 dark:bg-slate-700" />
                  <span>
                    มูลค่าที่เลือก:{" "}
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                      ฿{formatCurrency(selectedAmount)}
                    </strong>{" "}
                    (ภาษี ฿{formatCurrency(selectedVat)})
                  </span>
                </>
              )}
            </>
          ) : (
            <span>
              ผู้จำหน่ายที่มีรายการ:{" "}
              <strong className="font-mono text-slate-900 dark:text-slate-100">{filteredVendorSummaries.length}</strong> ราย
            </span>
          )}
        </div>

        {/* ขวา: ปุ่มคีย์ลัด Function Keys มาตรฐาน */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setVendorModalOpen(true)}
            className="h-7 text-xs gap-1"
          >
            <Search className="w-3.5 h-3.5 text-emerald-600" />
            ค้นหาเจ้าหนี้ (F2)
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              clearError()
              setMode((prev) => (prev === "NEW" ? "EDIT" : "NEW"))
              setSelectedKeys([])
            }}
            className={cn(
              "h-7 text-xs gap-1",
              mode === "EDIT" && "border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100"
            )}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {mode === "EDIT" ? "กลับบันทึกใหม่ (F5)" : "แก้ไข / คืนสถานะ (F5)"}
          </Button>

          {selectedKeys.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                clearError()
                setSelectedKeys([])
              }}
              className="h-7 text-xs"
            >
              ล้างการเลือก (F12)
            </Button>
          )}

          {mode === "NEW" && selectedVendor && selectedItems.length > 0 && (
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={handlePreviewConvert}
              className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1"
            >
              {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileCheck className="w-3.5 h-3.5" />}
              ตรวจสอบและดำเนินการ (Enter)
            </Button>
          )}

          {mode === "EDIT" && selectedVendor && selectedItems.length > 0 && (
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={() => setConfirmRestoreOpen(true)}
              className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              คืนสถานะที่เลือก
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/tax")}
            className="h-7 text-xs gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* หน้าต่างค้นหาผู้จำหน่าย / เจ้าหนี้ (F2/F4) */}
      <VendorLookupModal
        open={vendorModalOpen}
        onOpenChange={setVendorModalOpen}
        companyCode={companyCode}
        branchCode={branchCode}
        mode={mode}
        editYear={editYear}
        allowFilterTabs={true}
        title="ค้นหาผู้จำหน่าย / เจ้าหนี้"
        onSelect={handleSelectVendor}
      />

      {/* หน้าต่างเลือกเจ้าหนี้ปลายทางสำหรับออกใบกำกับ */}
      <VendorLookupModal
        open={toVendorModalOpen}
        onOpenChange={setToVendorModalOpen}
        companyCode={companyCode}
        branchCode={branchCode}
        mode="NEW"
        editYear={editYear}
        allowFilterTabs={false}
        title="เลือกเจ้าหนี้ที่ออกใบกำกับภาษี"
        onSelect={(v) => {
          clearError()
          setToVendor(v)
        }}
      />

      {/* หน้าต่างยืนยันการเปลี่ยนเป็นใบกำกับภาษีและลงบัญชี */}
      <ConfirmConvertModal
        open={confirmConvertOpen}
        onOpenChange={setConfirmConvertOpen}
        preview={previewData}
        submitting={submitting}
        onConfirm={handleConfirmConvert}
      />

      {/* หน้าต่างยืนยันคืนสถานะใบแจ้งหนี้ */}
      <ConfirmRestoreModal
        open={confirmRestoreOpen}
        onOpenChange={setConfirmRestoreOpen}
        items={selectedItems}
        submitting={submitting}
        onConfirm={handleConfirmRestore}
      />
    </div>
  )
}
