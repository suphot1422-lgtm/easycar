"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileCheck2,
  RefreshCw,
  Save,
  Search,
  Wallet,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import {
  AS400LiveSearchInput,
  AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { fmtThaiInt, fmtThaiMoney, RED_API_BASE } from "../_shared/redUtils"
import { ProvinceLookupModal } from "../_shared/RedPlateLookupModals"
import {
  EntryDraftState,
  ERR_INPUT_CLS,
  NextDocPreview,
  PendingAdvanceItem,
  PendingAdvanceVoucher,
  pendingAdvanceKey,
  Rpm230LookupOptions,
  YearMode,
} from "./types"

interface Props {
  isEdit: boolean
  options: Rpm230LookupOptions
  draft: EntryDraftState
  existingItems: PendingAdvanceItem[]
  onChangeDraft: (updater: (prev: EntryDraftState) => EntryDraftState) => void
  onCancel: () => void
  onSaved: (res: {
    yar: number
    company_code: string
    branch_code: string
    doc_no: number
    doc_no_fmt: string
    message: string
  }) => void
}

type InvalidEntryField = "company" | "branch" | "department" | "doc_date" | "items" | null

export function Rpm230EntryView({
  isEdit,
  options,
  draft,
  existingItems,
  onChangeDraft,
  onCancel,
  onSaved,
}: Props) {
  const [pendingList, setPendingList] = useState<PendingAdvanceItem[]>([])
  const [voucherList, setVoucherList] = useState<PendingAdvanceVoucher[]>([])
  const [loadingPending, setLoadingPending] = useState(false)
  const [search, setSearch] = useState("")
  const [selectedMap, setSelectedMap] = useState<Record<string, PendingAdvanceItem>>({})
  const [nextDocInfo, setNextDocInfo] = useState<NextDocPreview | null>(null)
  const [confirmReady, setConfirmReady] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<InvalidEntryField>(null)
  const [provinceTargetKey, setProvinceTargetKey] = useState<string | null>(null)
  const [focusedProvinceKey, setFocusedProvinceKey] = useState<string | null>(null)
  const [provinceOverrides, setProvinceOverrides] = useState<
    Record<string, { province_code: string; province_name: string }>
  >({})

  const clearErr = useCallback(() => {
    setFormError(null)
    setInvalidField(null)
  }, [])

  const branchChoices = useMemo(() => {
    const matched = options.branches.filter((b) => b.company_code === draft.company_code)
    return matched.length > 0 ? matched : options.branches.filter((b) => b.company_code === "99")
  }, [options.branches, draft.company_code])

  const deptChoices = useMemo(() => {
    if (options.departments.length > 0) return options.departments
    return [{ code: "01", name: "แผนกขาย" }]
  }, [options.departments])

  useEffect(() => {
    if (!isEdit) {
      setSelectedMap({})
      return
    }
    const init: Record<string, PendingAdvanceItem> = {}
    for (const it of existingItems) {
      init[pendingAdvanceKey(it)] = it
    }
    setSelectedMap(init)
    setProvinceOverrides({})
  }, [isEdit, existingItems])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2" && focusedProvinceKey && !provinceTargetKey) {
        e.preventDefault()
        setProvinceTargetKey(focusedProvinceKey)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [focusedProvinceKey, provinceTargetKey])

  useEffect(() => {
    if (isEdit) return
    if (!draft.company_code || !draft.branch_code || !draft.doc_date.trim()) return
    const parsed = parseAS400Date(draft.doc_date)
    if (!parsed) return

    const qs = new URLSearchParams({
      company_code: draft.company_code,
      branch_code: draft.branch_code,
      doc_date: draft.doc_date.trim(),
    })
    fetch(`${RED_API_BASE}/rpm230c/next-doc?${qs.toString()}`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) {
          setNextDocInfo(null)
          setFormError(d.detail || "ไม่สามารถตรวจสอบวันที่และเลขที่เอกสารได้")
          setInvalidField("doc_date")
          return
        }
        const info = d as NextDocPreview
        setNextDocInfo(info)
        onChangeDraft((prev) => ({
          ...prev,
          doc_no: Number(info.doc_no || 0),
          doc_no_fmt: info.doc_no_fmt || "",
        }))
        if (info.is_locked || info.is_future || info.error_message) {
          setInvalidField("doc_date")
          setFormError(info.error_message || "วันที่คืนทดรองไม่อยู่ในช่วงที่อนุญาตให้บันทึก")
        } else {
          setFormError((prev) =>
            prev && (prev.includes("วันที่") || prev.includes("งวด") || prev.includes("เลขที่เอกสาร"))
              ? null
              : prev
          )
          setInvalidField((prev) => (prev === "doc_date" ? null : prev))
        }
      })
      .catch(() => {})
  }, [isEdit, draft.company_code, draft.branch_code, draft.doc_date, onChangeDraft])

  const loadPendingAdvances = useCallback(async () => {
    if (!draft.company_code || !draft.branch_code) return
    setLoadingPending(true)
    try {
      const qs = new URLSearchParams({
        company_code: draft.company_code,
        branch_code: draft.branch_code,
        year_mode: draft.year_mode,
      })
      if (draft.adv_year.trim() && /^\d+$/.test(draft.adv_year.trim())) {
        qs.set("adv_year", draft.adv_year.trim())
      }
      if (draft.adv_no.trim() && /^\d+$/.test(draft.adv_no.trim())) {
        qs.set("adv_no", draft.adv_no.trim())
      }
      const res = await fetch(`${RED_API_BASE}/rpm230c/pending-advances?${qs.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setPendingList((data.items || []) as PendingAdvanceItem[])
        setVoucherList((data.vouchers || []) as PendingAdvanceVoucher[])
      } else {
        setPendingList([])
        setVoucherList([])
      }
    } catch {
      setPendingList([])
      setVoucherList([])
    } finally {
      setLoadingPending(false)
    }
  }, [draft.company_code, draft.branch_code, draft.year_mode, draft.adv_year, draft.adv_no])

  useEffect(() => {
    loadPendingAdvances()
  }, [loadPendingAdvances])

  const combinedRows = useMemo(() => {
    const map = new Map<string, PendingAdvanceItem>()
    if (isEdit) {
      for (const it of existingItems) {
        const k = pendingAdvanceKey(it)
        const ov = provinceOverrides[k]
        map.set(k, {
          ...it,
          ...(ov ? { province_code: ov.province_code, province_name: ov.province_name } : {}),
          is_existing_in_voucher: true,
        })
      }
    }
    for (const it of pendingList) {
      const k = pendingAdvanceKey(it)
      if (!map.has(k)) {
        const ov = provinceOverrides[k]
        map.set(k, ov ? { ...it, province_code: ov.province_code, province_name: ov.province_name } : it)
      }
    }
    return Array.from(map.values())
  }, [isEdit, existingItems, pendingList, provinceOverrides])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return combinedRows
    return combinedRows.filter((r) =>
      [
        r.adv_no_fmt,
        `${r.yar}-${r.adv_no_fmt}`,
        r.adv_rec_no_fmt,
        r.order_no_fmt,
        r.engine_no,
        r.chassis_no,
        r.customer_code,
        r.customer_name,
        r.red_plate,
        r.product_name,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [combinedRows, search])

  const selectedItems = useMemo(() => Object.values(selectedMap), [selectedMap])
  const totalSelectedAmount = useMemo(
    () => selectedItems.reduce((acc, it) => acc + Number(it.amount || 0), 0),
    [selectedItems]
  )
  const vatBasePreview = useMemo(
    () =>
      draft.year_mode === "ge19"
        ? Math.round((totalSelectedAmount / 1.07) * 100) / 100
        : totalSelectedAmount,
    [draft.year_mode, totalSelectedAmount]
  )
  const vatAmtPreview = useMemo(
    () =>
      draft.year_mode === "ge19"
        ? Math.round((totalSelectedAmount - vatBasePreview) * 100) / 100
        : 0,
    [draft.year_mode, totalSelectedAmount, vatBasePreview]
  )

  const voucherIdOf = (it: PendingAdvanceItem) => `${it.yar}-${it.adv_no}`
  const activeSelectedVoucherId = useMemo(() => {
    const first = selectedItems[0]
    return first ? voucherIdOf(first) : null
  }, [selectedItems])

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => Boolean(selectedMap[pendingAdvanceKey(r)]))

  const toggleRow = (row: PendingAdvanceItem) => {
    const k = pendingAdvanceKey(row)
    if (!selectedMap[k] && activeSelectedVoucherId && voucherIdOf(row) !== activeSelectedVoucherId) {
      setInvalidField("items")
      setFormError(
        `ใบคืนเงินทดรองจ่าย 1 ฉบับ สามารถอ้างอิงได้เพียง 1 ใบเบิกทดรองเท่านั้น (กำลังเลือกใบเบิก ${selectedItems[0].yar}-${selectedItems[0].adv_no_fmt} อยู่)`
      )
      return
    }
    setSelectedMap((prev) => {
      const next = { ...prev }
      if (next[k]) delete next[k]
      else next[k] = row
      return next
    })
    setConfirmReady(false)
    clearErr()
  }

  const clearFilteredSelection = () => {
    setSelectedMap((prev) => {
      const next = { ...prev }
      for (const r of filteredRows) delete next[pendingAdvanceKey(r)]
      return next
    })
    setConfirmReady(false)
    clearErr()
  }

  const toggleAllFiltered = () => {
    if (allFilteredSelected) {
      clearFilteredSelection()
      return
    }
    const distinctVouchers = new Set(filteredRows.map(voucherIdOf))
    if (distinctVouchers.size > 1) {
      setInvalidField("items")
      setFormError(
        "พบรายการค้างคืนจากหลายใบเบิกทดรอง กรุณาเลือกอ้างอิงใบเบิกทดรองจากช่องด้านบนก่อนเลือกทั้งหมด (1 ใบคืนต่อ 1 ใบเบิก)"
      )
      return
    }
    const targetVoucher = filteredRows[0] ? voucherIdOf(filteredRows[0]) : null
    if (activeSelectedVoucherId && targetVoucher && activeSelectedVoucherId !== targetVoucher) {
      setInvalidField("items")
      setFormError("ไม่สามารถเลือกรายการข้ามใบเบิกทดรองได้ กรุณาล้างรายการที่เลือกก่อน")
      return
    }
    setSelectedMap((prev) => {
      const next = { ...prev }
      for (const r of filteredRows) next[pendingAdvanceKey(r)] = r
      return next
    })
    setConfirmReady(false)
    clearErr()
  }

  const updateRowProvince = (key: string, provCode: string, provName: string) => {
    setProvinceOverrides((prev) => ({
      ...prev,
      [key]: { province_code: provCode, province_name: provName },
    }))
    setPendingList((prev) =>
      prev.map((it) =>
        pendingAdvanceKey(it) === key
          ? { ...it, province_code: provCode, province_name: provName }
          : it
      )
    )
    setSelectedMap((prev) => {
      if (!prev[key]) return prev
      return {
        ...prev,
        [key]: { ...prev[key], province_code: provCode, province_name: provName },
      }
    })
  }

  const validateBeforeConfirm = (): boolean => {
    clearErr()
    if (!draft.company_code) {
      setInvalidField("company")
      setFormError("กรุณาเลือกบริษัท")
      return false
    }
    if (!draft.branch_code) {
      setInvalidField("branch")
      setFormError("กรุณาเลือกสาขา")
      return false
    }
    if (!draft.department) {
      setInvalidField("department")
      setFormError("กรุณาเลือกแผนก")
      return false
    }
    if (!draft.doc_date.trim() || !parseAS400Date(draft.doc_date)) {
      setInvalidField("doc_date")
      setFormError("กรุณาระบุวันที่คืนเงินทดรองให้ถูกต้อง (วว/ดด/ปป)")
      return false
    }
    if (!isEdit && nextDocInfo && (nextDocInfo.is_locked || nextDocInfo.is_future || nextDocInfo.error_message)) {
      setInvalidField("doc_date")
      setFormError(nextDocInfo.error_message || "วันที่คืนทดรองไม่อยู่ในช่วงที่อนุญาตให้บันทึก")
      return false
    }
    if (selectedItems.length === 0) {
      setInvalidField("items")
      setFormError("กรุณาเลือกรายการเบิกเงินทดรองจ่ายที่ค้างคืนอย่างน้อย 1 รายการ")
      return false
    }
    const distinctVouchers = new Set(selectedItems.map(voucherIdOf))
    if (distinctVouchers.size > 1) {
      setInvalidField("items")
      setFormError("ใบคืนเงินทดรองจ่าย 1 ฉบับ สามารถอ้างอิงได้เพียง 1 ใบเบิกทดรองเท่านั้น")
      return false
    }
    return true
  }

  const handleRequestConfirm = () => {
    if (!validateBeforeConfirm()) return
    setConfirmReady(true)
  }

  const handleSubmit = async () => {
    if (!validateBeforeConfirm()) return
    setSubmitting(true)
    try {
      const payload = {
        company_code: draft.company_code,
        branch_code: draft.branch_code,
        department: draft.department || "01",
        doc_date: draft.doc_date.trim(),
        year_mode: draft.year_mode,
        items: selectedItems.map((it) => ({
          yar: it.yar,
          company_code: it.company_code,
          branch_code: it.branch_code,
          dcd: it.dcd || "423",
          doc_no: it.adv_no,
          seq: it.seq,
          province_code: it.province_code || undefined,
        })),
      }
      const url = isEdit
        ? `${RED_API_BASE}/rpm230c/returns/${draft.yar}/${draft.company_code}/${draft.branch_code}/${draft.doc_no}`
        : `${RED_API_BASE}/rpm230c/returns`
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setConfirmReady(false)
        setFormError(data.detail || "ไม่สามารถบันทึกใบคืนเงินทดรองจ่ายได้")
        return
      }
      onSaved({
        yar: Number(data.yar || draft.yar || 0),
        company_code: data.company_code || draft.company_code,
        branch_code: data.branch_code || draft.branch_code,
        doc_no: Number(data.doc_no || draft.doc_no),
        doc_no_fmt: data.doc_no_fmt || draft.doc_no_fmt,
        message:
          data.message ||
          `บันทึกใบคืนเงินทดรองจ่ายเลขที่ ${data.doc_no_fmt || draft.doc_no_fmt} เรียบร้อยแล้ว`,
      })
    } catch {
      setConfirmReady(false)
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  const selectedVoucherKey =
    draft.adv_year.trim() && draft.adv_no.trim()
      ? `${draft.adv_year.trim()}-${draft.adv_no.trim().padStart(6, "0")}`
      : ""

  return (
    <>
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Clean White Header + Inline Horizontal Form (h-7) */}
        <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400">
                <Wallet className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  {isEdit
                    ? `แก้ไขใบคืนเงินทดรองจ่าย เลขที่ ${draft.doc_no_fmt}`
                    : "บันทึกใบคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง"}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  เลือกประเภทปี ระบุหัวเอกสาร และติ๊กเลือกรายการค้างคืนจากใบเบิกทดรองเดียวกัน (1 ใบคืนต่อ 1 ใบเบิก)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
                {(
                  [
                    { value: "ge19" as YearMode, label: "ปี 2562+ (มี VAT/ใบลดหนี้)" },
                    { value: "le18" as YearMode, label: "ปี 2561 ลงไป" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isEdit}
                    onClick={() => {
                      if (draft.year_mode === opt.value) return
                      onChangeDraft((prev) => ({
                        ...prev,
                        year_mode: opt.value,
                        adv_year: "",
                        adv_no: "",
                      }))
                      setSelectedMap({})
                      setConfirmReady(false)
                      clearErr()
                    }}
                    className={cn(
                      "px-2.5 py-1 rounded font-semibold transition-colors disabled:opacity-75",
                      draft.year_mode === opt.value
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <Badge variant="outline" className="font-mono text-xs font-bold bg-rose-50 text-rose-700 border-rose-200">
                เลขที่: {draft.doc_no_fmt || "รอกำหนด"}
              </Badge>
            </div>
          </div>

          {/* Row 1: Header Fields (Inline Horizontal h-7) */}
          <div className="pt-1.5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท *:</label>
              <select
                disabled={isEdit}
                value={draft.company_code}
                onChange={(e) => {
                  const cmp = e.target.value
                  const matched = options.branches.filter((b) => b.company_code === cmp)
                  const nextBrn = matched.length > 0 ? matched[0].code : "00"
                  onChangeDraft((prev) => ({
                    ...prev,
                    company_code: cmp,
                    branch_code: nextBrn,
                    adv_year: "",
                    adv_no: "",
                  }))
                  setSelectedMap({})
                  setConfirmReady(false)
                  clearErr()
                }}
                className={cn(
                  "h-7 flex-1 min-w-0 px-2 rounded border bg-white text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-600",
                  invalidField === "company" ? ERR_INPUT_CLS : "border-slate-300"
                )}
              >
                {options.companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา *:</label>
              <select
                disabled={isEdit}
                value={draft.branch_code}
                onChange={(e) => {
                  onChangeDraft((prev) => ({
                    ...prev,
                    branch_code: e.target.value,
                    adv_year: "",
                    adv_no: "",
                  }))
                  setSelectedMap({})
                  setConfirmReady(false)
                  clearErr()
                }}
                className={cn(
                  "h-7 flex-1 min-w-0 px-2 rounded border bg-white text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-600",
                  invalidField === "branch" ? ERR_INPUT_CLS : "border-slate-300"
                )}
              >
                {branchChoices.map((b) => (
                  <option key={`${b.company_code}-${b.code}`} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">แผนก *:</label>
              <select
                value={draft.department}
                onChange={(e) => {
                  onChangeDraft((prev) => ({ ...prev, department: e.target.value }))
                  clearErr()
                }}
                className={cn(
                  "h-7 flex-1 min-w-0 px-2 rounded border bg-white text-xs text-slate-900",
                  invalidField === "department" ? ERR_INPUT_CLS : "border-slate-300"
                )}
              >
                {deptChoices.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่คืน *:</label>
              <div className="flex-1 min-w-0">
                <AS400DatePicker
                  disabled={isEdit}
                  value={draft.doc_date}
                  onChange={(val) => {
                    onChangeDraft((prev) => ({ ...prev, doc_date: val }))
                    setConfirmReady(false)
                    clearErr()
                  }}
                  inputClassName={cn(
                    "h-7",
                    invalidField === "doc_date" ? ERR_INPUT_CLS : "border-slate-300"
                  )}
                />
              </div>
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขที่:</label>
              <Input
                readOnly
                value={draft.doc_no_fmt || "-"}
                className="h-7 flex-1 min-w-0 font-mono font-bold text-center text-xs bg-slate-100 border-slate-200 text-rose-700"
              />
            </div>
          </div>

          {/* Row 2: Advance Voucher Filter & Search (Inline Horizontal h-7) */}
          <div className="pt-1.5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-5 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                อ้างอิงใบเบิก:
              </label>
              <select
                value={selectedVoucherKey}
                onChange={(e) => {
                  const val = e.target.value
                  if (!val) {
                    onChangeDraft((prev) => ({ ...prev, adv_year: "", adv_no: "" }))
                  } else {
                    const [yy, no] = val.split("-")
                    onChangeDraft((prev) => ({ ...prev, adv_year: yy || "", adv_no: no || "" }))
                  }
                  clearErr()
                }}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 bg-white text-xs text-slate-900"
              >
                <option value="">-- ทุกใบเบิกทดรองที่ค้างคืน ({fmtThaiInt(voucherList.length)} ใบ) --</option>
                {voucherList.map((v) => {
                  const vKey = `${v.yar}-${String(v.adv_no).padStart(6, "0")}`
                  return (
                    <option key={vKey} value={vKey}>
                      ใบเบิก {v.yar}-{v.adv_no_fmt} ({v.adv_date} · {fmtThaiInt(v.item_count)} คัน · {fmtThaiMoney(v.total_amount)} บ.)
                    </option>
                  )
                })}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ปี:</label>
              <Input
                value={draft.adv_year}
                maxLength={2}
                onChange={(e) =>
                  onChangeDraft((prev) => ({
                    ...prev,
                    adv_year: e.target.value.replace(/\D/g, ""),
                  }))
                }
                placeholder="26"
                className="h-7 flex-1 min-w-0 font-mono text-center text-xs bg-white border-slate-300"
              />
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขใบเบิก:</label>
              <Input
                value={draft.adv_no}
                maxLength={6}
                onChange={(e) =>
                  onChangeDraft((prev) => ({
                    ...prev,
                    adv_no: e.target.value.replace(/\D/g, ""),
                  }))
                }
                placeholder="030001"
                className="h-7 flex-1 min-w-0 font-mono text-center text-xs bg-white border-slate-300"
              />
            </div>

            <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ลูกค้า เครื่อง ตัวถัง ป้ายแดง..."
                  className="h-7 pl-8 text-xs bg-white border-slate-300"
                />
              </div>
              {(draft.adv_year || draft.adv_no) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onChangeDraft((prev) => ({ ...prev, adv_year: "", adv_no: "" }))}
                  className="h-7 px-2 text-[11px] shrink-0"
                >
                  ล้าง
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <span className="font-bold text-slate-800 text-xs">
              รายการเงินทดรองจ่ายที่ค้างคืน ({fmtThaiInt(filteredRows.length)} รายการ)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={filteredRows.length === 0 || allFilteredSelected}
                onClick={() => {
                  if (!allFilteredSelected) toggleAllFiltered()
                }}
                className="h-7 px-2 text-[11px]"
              >
                เลือกทั้งหมด
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={filteredRows.every((r) => !selectedMap[pendingAdvanceKey(r)])}
                onClick={clearFilteredSelection}
                className="h-7 px-2 text-[11px]"
              >
                ไม่เลือกทั้งหมด
              </Button>
            </div>
          </div>

          {formError && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        {/* Scrollable Table Body */}
        <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
          <div
            className={cn(
              "flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border shadow-sm overflow-auto",
              invalidField === "items" ? "border-rose-400 ring-1 ring-rose-300" : "border-slate-200 dark:border-slate-800"
            )}
          >
            <Table className="border-collapse">
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
                <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700 divide-x divide-slate-200 dark:divide-slate-700">
                  <TableHead className="w-12 text-center text-xs font-semibold text-slate-700">เลือก</TableHead>
                  <TableHead className="text-center text-xs font-semibold text-slate-700">อ้างอิงใบเบิก</TableHead>
                  <TableHead className="text-left text-xs font-semibold text-slate-700">ชื่อลูกค้า</TableHead>
                  <TableHead className="text-center text-xs font-semibold text-slate-700">เลขเครื่อง</TableHead>
                  <TableHead className="text-center text-xs font-semibold text-slate-700">เลขตัวถัง</TableHead>
                  <TableHead className="text-center text-xs font-semibold text-slate-700">เลขใบจอง</TableHead>
                  <TableHead className="text-center text-xs font-semibold text-slate-700">ทะเบียนป้ายแดง</TableHead>
                  <TableHead className="w-44 text-center text-xs font-semibold text-slate-700">จังหวัดป้ายแดง</TableHead>
                  <TableHead className="text-center text-xs font-semibold text-slate-700">ใบรับมัดจำ / วันที่</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-slate-700">จำนวนเงิน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingPending ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-28 text-center text-xs text-slate-400">
                      <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                      กำลังโหลดรายการเงินทดรองจ่ายที่ค้างคืน...
                    </TableCell>
                  </TableRow>
                ) : filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-28 text-center text-xs text-slate-400">
                      ไม่พบรายการเงินทดรองจ่ายที่รอคืนตามเงื่อนไขที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRows.map((row) => {
                    const key = pendingAdvanceKey(row)
                    const checked = Boolean(selectedMap[key])
                    const differentVoucher =
                      Boolean(activeSelectedVoucherId) && voucherIdOf(row) !== activeSelectedVoucherId
                    return (
                      <TableRow
                        key={key}
                        onClick={() => toggleRow(row)}
                        className={cn(
                          "cursor-pointer text-xs border-b border-slate-200 dark:border-slate-800 divide-x divide-slate-200 dark:divide-slate-800 transition-colors",
                          checked
                            ? "bg-emerald-50/70 dark:bg-emerald-950/30 font-medium"
                            : differentVoucher
                            ? "opacity-60 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        )}
                      >
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRow(row)}
                            className="h-3.5 w-3.5 accent-emerald-700 cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono font-semibold text-slate-900">
                          {row.yar}-{row.adv_no_fmt}
                          {row.is_existing_in_voucher && (
                            <Badge
                              variant="outline"
                              className="ml-1.5 text-[10px] bg-amber-50 text-amber-800 border-amber-300"
                            >
                              เดิม
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-slate-800">
                          <div>{row.customer_name || "-"}</div>
                          {row.customer_code && (
                            <div className="text-[11px] font-mono text-slate-500">{row.customer_code}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700">{row.engine_no || "-"}</TableCell>
                        <TableCell className="text-center font-mono text-slate-700">{row.chassis_no || "-"}</TableCell>
                        <TableCell className="text-center font-mono text-slate-700">
                          {row.order_no_fmt ? `${row.order_year}-${row.order_no_fmt}` : "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-rose-700">
                          {row.red_plate || "-"}
                        </TableCell>
                        <TableCell
                          className="p-0.5 text-center"
                          onClick={(e) => e.stopPropagation()}
                          onFocus={() => setFocusedProvinceKey(key)}
                          onBlur={() =>
                            setFocusedProvinceKey((prev) => (prev === key ? null : prev))
                          }
                        >
                          <AS400LiveSearchInput
                            value={row.province_code || ""}
                            displayValue={
                              row.province_name
                                ? `${row.province_code} — ${row.province_name}`
                                : row.province_code || ""
                            }
                            maxLength={2}
                            placeholder="รหัสจังหวัด"
                            inputClassName="h-7 w-full text-xs"
                            onChange={(val) => updateRowProvince(key, val.toUpperCase(), "")}
                            onSelect={(opt: AS400LiveSearchOption) =>
                              updateRowProvince(key, opt.code, opt.label)
                            }
                            onOpenLookup={() => setProvinceTargetKey(key)}
                            fetchOptions={async (q) => {
                              const res = await fetch(
                                `${RED_API_BASE}/lookup/provinces?search=${encodeURIComponent(q)}&limit=12`
                              )
                              if (!res.ok) return []
                              const d = await res.json()
                              return (d.items || []).map(
                                (p: { code: string; name?: string; eng_name?: string }) => ({
                                  key: p.code,
                                  code: p.code,
                                  label: p.name || p.eng_name || p.code,
                                  raw: p,
                                })
                              )
                            }}
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700">
                          <div>{row.adv_rec_no_fmt || "-"}</div>
                          {row.adv_rec_date && (
                            <div className="text-[11px] text-slate-500">{row.adv_rec_date}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-700">
                          {fmtThaiMoney(row.amount)}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Pinned Sticky Footer */}
        <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 space-y-2 text-xs select-none">
          {confirmReady && (
            <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2 text-emerald-900 font-semibold">
                <FileCheck2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div>
                    ยืนยันการ{isEdit ? "แก้ไข" : "บันทึก"}ใบคืนเงินทดรองจ่าย เลขที่ {draft.doc_no_fmt || "-"}
                  </div>
                  <div className="text-[11px] font-normal text-emerald-800">
                    วันที่คืน {draft.doc_date} · แผนก {draft.department} · จำนวน{" "}
                    <strong className="font-mono">{fmtThaiInt(selectedItems.length)}</strong> คัน · ยอดรวม{" "}
                    <strong className="font-mono">{fmtThaiMoney(totalSelectedAmount)}</strong> บาท
                    {draft.year_mode === "ge19" ? " (แยก VAT 7% และออกใบลดหนี้อัตโนมัติ)" : ""}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => setConfirmReady(false)}
                  className="h-7 text-xs bg-white"
                >
                  ย้อนกลับแก้ไข
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                  {submitting ? "กำลังบันทึก..." : "ยืนยันบันทึกใบคืนทดรอง"}
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-4 text-slate-600">
              <span>
                เลือกแล้ว <strong className="font-mono text-slate-900">{fmtThaiInt(selectedItems.length)}</strong> คัน
              </span>
              {draft.year_mode === "ge19" && (
                <>
                  <span>
                    ก่อนภาษี <strong className="font-mono text-slate-800">{fmtThaiMoney(vatBasePreview)}</strong>
                  </span>
                  <span>
                    ภาษี 7% <strong className="font-mono text-slate-800">{fmtThaiMoney(vatAmtPreview)}</strong>
                  </span>
                </>
              )}
              <span>
                ยอดรวมคืนทดรอง{" "}
                <strong className="font-mono text-sm text-rose-700">
                  {fmtThaiMoney(totalSelectedAmount)} บาท
                </strong>
              </span>
              {draft.year_mode === "ge19" && selectedItems.length > 0 && (
                <Badge variant="outline" className="bg-sky-50 text-sky-800 border-sky-300 text-[10px]">
                  ออกใบลดหนี้อัตโนมัติ
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onCancel}
                className="h-7 text-xs border-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
                กลับหน้ารายการ (F12)
              </Button>
              {!confirmReady && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleRequestConfirm}
                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  ตรวจสอบและยืนยันบันทึก
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <ProvinceLookupModal
        open={Boolean(provinceTargetKey)}
        onOpenChange={(open) => {
          if (!open) setProvinceTargetKey(null)
        }}
        onSelect={(prov) => {
          if (provinceTargetKey) {
            updateRowProvince(provinceTargetKey, prov.code, prov.name || prov.eng_name || prov.code)
          }
          setProvinceTargetKey(null)
        }}
      />
    </>
  )
}
