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
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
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
import {
  EntryDraftState,
  ERR_INPUT_CLS,
  NextDocPreview,
  PendingDepositItem,
  pendingDepositKey,
  Rpm220LookupOptions,
} from "./types"

interface Props {
  isEdit: boolean
  options: Rpm220LookupOptions
  draft: EntryDraftState
  existingItems: PendingDepositItem[]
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

export function Rpm220EntryView({
  isEdit,
  options,
  draft,
  existingItems,
  onChangeDraft,
  onCancel,
  onSaved,
}: Props) {
  const [pendingList, setPendingList] = useState<PendingDepositItem[]>([])
  const [loadingPending, setLoadingPending] = useState(false)
  const [search, setSearch] = useState("")
  const [selectedMap, setSelectedMap] = useState<Record<string, PendingDepositItem>>({})
  const [payAmounts, setPayAmounts] = useState<Record<string, number>>({})
  const [nextDocInfo, setNextDocInfo] = useState<NextDocPreview | null>(null)
  const [confirmReady, setConfirmReady] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<InvalidEntryField>(null)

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
      setPayAmounts({})
      return
    }
    const init: Record<string, PendingDepositItem> = {}
    const initAmt: Record<string, number> = {}
    for (const it of existingItems) {
      const k = pendingDepositKey(it)
      init[k] = it
      initAmt[k] = Number(it.pay_amount ?? it.balance_amount ?? 0)
    }
    setSelectedMap(init)
    setPayAmounts(initAmt)
  }, [isEdit, existingItems])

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
    fetch(`${RED_API_BASE}/rpm220c/next-doc?${qs.toString()}`)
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
          setFormError(info.error_message || "วันที่เบิกไม่อยู่ในช่วงที่อนุญาตให้บันทึก")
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

  const loadPendingDeposits = useCallback(async () => {
    if (!draft.company_code || !draft.branch_code) return
    setLoadingPending(true)
    try {
      const qs = new URLSearchParams({
        company_code: draft.company_code,
        branch_code: draft.branch_code,
      })
      const res = await fetch(`${RED_API_BASE}/rpm220c/pending-deposits?${qs.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setPendingList((data.items || []) as PendingDepositItem[])
      } else {
        setPendingList([])
      }
    } catch {
      setPendingList([])
    } finally {
      setLoadingPending(false)
    }
  }, [draft.company_code, draft.branch_code])

  useEffect(() => {
    loadPendingDeposits()
  }, [loadPendingDeposits])

  const combinedRows = useMemo(() => {
    const map = new Map<string, PendingDepositItem>()
    if (isEdit) {
      for (const it of existingItems) {
        map.set(pendingDepositKey(it), { ...it, is_existing_in_voucher: true })
      }
    }
    for (const it of pendingList) {
      const k = pendingDepositKey(it)
      if (!map.has(k)) map.set(k, it)
    }
    return Array.from(map.values())
  }, [isEdit, existingItems, pendingList])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return combinedRows
    return combinedRows.filter((r) =>
      [
        r.doc_no_fmt,
        `${r.yar}-${r.doc_no_fmt}`,
        r.order_no_fmt,
        r.engine_no,
        r.chassis_no,
        r.customer_code,
        r.customer_name,
        r.full_plate,
        r.product_name,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [combinedRows, search])

  const getRowPayAmount = useCallback(
    (it: PendingDepositItem): number => {
      const k = pendingDepositKey(it)
      if (typeof payAmounts[k] === "number" && Number.isFinite(payAmounts[k])) {
        return payAmounts[k]
      }
      return Number(it.balance_amount || 0)
    },
    [payAmounts]
  )

  const selectedItems = useMemo(() => Object.values(selectedMap), [selectedMap])
  const totalSelectedAmount = useMemo(
    () => selectedItems.reduce((acc, it) => acc + getRowPayAmount(it), 0),
    [selectedItems, getRowPayAmount]
  )

  const handlePayAmountChange = (row: PendingDepositItem, nextVal: number) => {
    const k = pendingDepositKey(row)
    const cleanVal = Math.max(0, Math.round((Number(nextVal) || 0) * 100) / 100)
    setPayAmounts((prev) => ({ ...prev, [k]: cleanVal }))
    setConfirmReady(false)
    clearErr()
  }

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => Boolean(selectedMap[pendingDepositKey(r)]))

  const toggleRow = (row: PendingDepositItem) => {
    const k = pendingDepositKey(row)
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
      for (const r of filteredRows) delete next[pendingDepositKey(r)]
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
    setSelectedMap((prev) => {
      const next = { ...prev }
      for (const r of filteredRows) next[pendingDepositKey(r)] = r
      return next
    })
    setConfirmReady(false)
    clearErr()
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
      setFormError("กรุณาระบุวันที่เบิกเงินทดรองให้ถูกต้อง (วว/ดด/ปป)")
      return false
    }
    if (!isEdit && nextDocInfo && (nextDocInfo.is_locked || nextDocInfo.is_future || nextDocInfo.error_message)) {
      setInvalidField("doc_date")
      setFormError(nextDocInfo.error_message || "วันที่เบิกไม่อยู่ในช่วงที่อนุญาตให้บันทึก")
      return false
    }
    if (selectedItems.length === 0) {
      setInvalidField("items")
      setFormError("กรุณาเลือกรายการรับเงินมัดจำป้ายแดงอย่างน้อย 1 รายการเพื่อเบิกเงินทดรอง")
      return false
    }
    for (const it of selectedItems) {
      const payAmt = getRowPayAmount(it)
      const maxAmt = Number(it.balance_amount || 0)
      if (payAmt <= 0) {
        setInvalidField("items")
        setFormError(`ยอดเบิกของใบรับมัดจำ ${it.yar}-${it.doc_no_fmt} ต้องมากกว่า 0 บาท`)
        return false
      }
      if (payAmt > maxAmt + 0.005) {
        setInvalidField("items")
        setFormError(
          `ยอดเบิกของใบรับมัดจำ ${it.yar}-${it.doc_no_fmt} (${fmtThaiMoney(payAmt)}) เกินยอดคงเหลือ (${fmtThaiMoney(maxAmt)})`
        )
        return false
      }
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
        items: selectedItems.map((it) => ({
          yar: it.yar,
          company_code: it.company_code,
          branch_code: it.branch_code,
          dcd: it.dcd || "120",
          doc_no: it.doc_no,
          seq: it.seq ?? 0,
          pay_amount: getRowPayAmount(it),
        })),
      }
      const url = isEdit
        ? `${RED_API_BASE}/rpm220c/advances/${draft.yar}/${draft.company_code}/${draft.branch_code}/${draft.doc_no}`
        : `${RED_API_BASE}/rpm220c/advances`
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setConfirmReady(false)
        setFormError(data.detail || "ไม่สามารถบันทึกใบเบิกเงินทดรองจ่ายได้")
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
          `บันทึกใบเบิกเงินทดรองจ่ายเลขที่ ${data.doc_no_fmt || draft.doc_no_fmt} เรียบร้อยแล้ว`,
      })
    } catch {
      setConfirmReady(false)
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Clean White Header + Inline Horizontal Form (h-7) */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
                {isEdit
                  ? `แก้ไขใบเบิกเงินทดรองจ่าย เลขที่ ${draft.doc_no_fmt}`
                  : "บันทึกใบเบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง"}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                ระบุหัวเอกสารและติ๊กเลือกรายการรับเงินมัดจำป้ายแดงที่ต้องการเบิกทดรอง (แก้ไขยอดเบิกบางส่วนได้ตามยอดคงเหลือ)
              </p>
            </div>
          </div>
          <Badge variant="outline" className="font-mono text-xs font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800">
            เลขที่ใบเบิกทดรอง: {draft.doc_no_fmt || "รอกำหนดเลขที่"}
          </Badge>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท *:</label>
            <select
              disabled={isEdit}
              value={draft.company_code}
              onChange={(e) => {
                const cmp = e.target.value
                const matched = options.branches.filter((b) => b.company_code === cmp)
                const nextBrn = matched.length > 0 ? matched[0].code : "00"
                onChangeDraft((prev) => ({ ...prev, company_code: cmp, branch_code: nextBrn }))
                setSelectedMap({})
                setPayAmounts({})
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
                onChangeDraft((prev) => ({ ...prev, branch_code: e.target.value }))
                setSelectedMap({})
                setPayAmounts({})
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
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่เบิก *:</label>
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-800 text-xs">
              รายการรับเงินมัดจำป้ายแดงที่ค้างเบิกทดรอง ({fmtThaiInt(filteredRows.length)} รายการ)
            </span>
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
              disabled={filteredRows.every((r) => !selectedMap[pendingDepositKey(r)])}
              onClick={clearFilteredSelection}
              className="h-7 px-2 text-[11px]"
            >
              ไม่เลือกทั้งหมด
            </Button>
          </div>
          <div className="relative w-72">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาใบรับมัดจำ ใบจอง เลขเครื่อง ชื่อลูกค้า ป้ายแดง..."
              className="h-7 pl-8 text-xs bg-white border-slate-300"
            />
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
                <TableHead className="text-center text-xs font-semibold text-slate-700">เลขใบรับมัดจำ</TableHead>
                <TableHead className="text-center text-xs font-semibold text-slate-700">วันที่รับ</TableHead>
                <TableHead className="text-center text-xs font-semibold text-slate-700">เลขใบจอง</TableHead>
                <TableHead className="text-center text-xs font-semibold text-slate-700">เลขเครื่อง</TableHead>
                <TableHead className="text-center text-xs font-semibold text-slate-700">รหัสลูกค้า</TableHead>
                <TableHead className="text-left text-xs font-semibold text-slate-700">ชื่อลูกค้า</TableHead>
                <TableHead className="text-center text-xs font-semibold text-slate-700">ทะเบียนป้ายแดง</TableHead>
                <TableHead className="text-right text-xs font-semibold text-slate-700">ยอดมัดจำ</TableHead>
                <TableHead className="text-right text-xs font-semibold text-slate-700">ยอดคงเหลือ</TableHead>
                <TableHead className="w-32 text-right text-xs font-semibold text-slate-700">ยอดเบิก</TableHead>
                <TableHead className="text-right text-xs font-semibold text-slate-700">คงเหลือหลังเบิก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingPending ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-28 text-center text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดรายการเงินมัดจำป้ายแดงที่ค้างเบิก...
                  </TableCell>
                </TableRow>
              ) : filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-28 text-center text-xs text-slate-400">
                    ไม่พบรายการรับเงินมัดจำป้ายแดงที่รอเบิกทดรอง
                  </TableCell>
                </TableRow>
              ) : (
                filteredRows.map((row) => {
                  const key = pendingDepositKey(row)
                  const checked = Boolean(selectedMap[key])
                  const payAmt = getRowPayAmount(row)
                  const remAfter = Math.max(0, Math.round((Number(row.balance_amount || 0) - payAmt) * 100) / 100)
                  const amtOver = checked && (payAmt <= 0 || payAmt > Number(row.balance_amount || 0) + 0.005)
                  return (
                    <TableRow
                      key={key}
                      onClick={() => toggleRow(row)}
                      className={cn(
                        "cursor-pointer text-xs border-b border-slate-200 dark:border-slate-800 divide-x divide-slate-200 dark:divide-slate-800 transition-colors",
                        checked ? "bg-emerald-50/70 dark:bg-emerald-950/30 font-medium" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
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
                        {row.yar}-{row.doc_no_fmt}
                        {row.is_existing_in_voucher && (
                          <Badge
                            variant="outline"
                            className="ml-1.5 text-[10px] bg-amber-50 text-amber-800 border-amber-300"
                          >
                            เดิม
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700">{row.receipt_date || "-"}</TableCell>
                      <TableCell className="text-center font-mono text-slate-700">
                        {row.order_no_fmt ? `${row.order_year}-${row.order_no_fmt}` : "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700">{row.engine_no || "-"}</TableCell>
                      <TableCell className="text-center font-mono text-slate-700">{row.customer_code || "-"}</TableCell>
                      <TableCell className="text-slate-800">{row.customer_name || "-"}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-rose-700">
                        {row.full_plate || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-700">
                        {fmtThaiMoney(row.deposit_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-slate-900">
                        {fmtThaiMoney(row.balance_amount)}
                      </TableCell>
                      <TableCell className="p-0.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <AS400AmountInput
                          value={payAmt}
                          disabled={!checked}
                          onChange={(val) => handlePayAmountChange(row, val)}
                          className={cn(
                            "h-7 w-full text-xs font-mono font-bold text-right",
                            amtOver
                              ? ERR_INPUT_CLS
                              : checked
                              ? "bg-white dark:bg-slate-800 border-emerald-400 text-emerald-800 dark:text-emerald-300"
                              : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400"
                          )}
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-600">
                        {checked ? fmtThaiMoney(remAfter) : fmtThaiMoney(row.balance_amount)}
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
                  ยืนยันการ{isEdit ? "แก้ไข" : "บันทึก"}ใบเบิกเงินทดรองจ่าย เลขที่ {draft.doc_no_fmt || "-"}
                </div>
                <div className="text-[11px] font-normal text-emerald-800">
                  วันที่เบิก {draft.doc_date} · แผนก {draft.department} · จำนวน{" "}
                  <strong className="font-mono">{fmtThaiInt(selectedItems.length)}</strong> คัน · ยอดรวมเบิก{" "}
                  <strong className="font-mono">{fmtThaiMoney(totalSelectedAmount)}</strong> บาท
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
                {submitting ? "กำลังบันทึก..." : "ยืนยันบันทึกใบเบิกทดรอง"}
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4 text-slate-600">
            <span>
              เลือกแล้ว <strong className="font-mono text-slate-900">{fmtThaiInt(selectedItems.length)}</strong> คัน
            </span>
            <span>
              ยอดรวมเบิกทดรอง{" "}
              <strong className="font-mono text-sm text-rose-700">
                {fmtThaiMoney(totalSelectedAmount)} บาท
              </strong>
            </span>
            <div className="hidden lg:flex items-center gap-1">
              {selectedItems.slice(0, 4).map((it) => (
                <Badge
                  key={pendingDepositKey(it)}
                  variant="outline"
                  className="bg-slate-50 font-mono text-[10px] text-rose-700 border-rose-200"
                >
                  {it.full_plate || it.doc_no_fmt}
                </Badge>
              ))}
              {selectedItems.length > 4 && (
                <Badge variant="outline" className="bg-slate-50 text-[10px] text-slate-600">
                  +{selectedItems.length - 4}
                </Badge>
              )}
            </div>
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
  )
}
