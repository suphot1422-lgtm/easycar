"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Package,
  Plus,
  Printer,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn, formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { normalizeDualQty } from "@/lib/unit-conversion"
import {
  DCD_MOV_SOH,
  DEFAULT_MOV_BY_DOC,
  Icm110HeaderInfo,
  Icm110LineItem,
  Icm110VoucherSummary,
  LookupOption,
  PAGE_SIZE,
  ProductLookupItem,
  SerialLookupItem,
  createEmptyLine,
  derivePeriodFromDmy,
  getMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Icm110FilterBar } from "./Icm110FilterBar"
import { Icm110HeaderCard } from "./Icm110HeaderCard"
import { Icm110ItemsTable } from "./Icm110ItemsTable"
import { Icm110CancelModal, Icm110LookupKind, Icm110LookupModal } from "./Icm110Modals"
import { Icm110PrintModal } from "./Icm110PrintModal"

export default function Icm110cPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")

  // Master Lookups
  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [allBranches, setAllBranches] = useState<LookupOption[]>([{ code: "00", company_code: "99", name: "สำนักงานใหญ่" }])
  const [departments, setDepartments] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [colors, setColors] = useState<LookupOption[]>([])
  const [movements, setMovements] = useState<LookupOption[]>([])
  const [lockDateFormatted, setLockDateFormatted] = useState("")

  // List Filters (Default 01/MM/YY .. Today)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterPeriod, setFilterPeriod] = useState("")
  const [filterDocCode, setFilterDocCode] = useState("ALL")
  const [filterWarehouse, setFilterWarehouse] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(() => getMonthStartDmy())
  const [dateTo, setDateTo] = useState(() => getTodayDmy())
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [manageFilter, setManageFilter] = useState<"ALL" | "EDITABLE" | "LOCKED">("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  // List Data
  const [vouchers, setVouchers] = useState<Icm110VoucherSummary[]>([])
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState("")
  const [listSuccess, setListSuccess] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIdx, setSelectedRowIdx] = useState(0)

  // Form States
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [docCode, setDocCode] = useState("211")
  const [editingDocNo, setEditingDocNo] = useState<number>(0)
  const [docNoDisplay, setDocNoDisplay] = useState("ออกเลขเมื่อบันทึก")
  const [docDate, setDocDate] = useState(() => getTodayDmy())
  const [period, setPeriod] = useState(() => derivePeriodFromDmy(getTodayDmy()))
  const [departmentCode, setDepartmentCode] = useState("")
  const [description, setDescription] = useState("")
  const [remarks1, setRemarks1] = useState("")
  const [remarks2, setRemarks2] = useState("")
  const [refDocNo, setRefDocNo] = useState("")
  const [refDocDate, setRefDocDate] = useState("")
  const [transportCost, setTransportCost] = useState(0)
  const [items, setItems] = useState<Icm110LineItem[]>(() => [createEmptyLine("211")])
  const [canEditCurrent, setCanEditCurrent] = useState(false)
  const [canCancelCurrent, setCanCancelCurrent] = useState(false)
  const [loadedHeader, setLoadedHeader] = useState<Icm110HeaderInfo | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  // Modals
  const [lookupKind, setLookupKind] = useState<Icm110LookupKind>(null)
  const [lookupRowIdx, setLookupRowIdx] = useState<number>(0)
  const [lookupSerialTarget, setLookupSerialTarget] = useState<"SER1" | "SER2">("SER1")
  const [cancelTarget, setCancelTarget] = useState<Icm110VoucherSummary | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState("")
  const [printOpen, setPrintOpen] = useState(false)

  const isReadOnly = formMode === "VIEW"

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const branchesForList = useMemo(() => {
    if (filterCompany === "ALL") return allBranches
    const f = allBranches.filter((b) => !b.company_code || b.company_code === filterCompany)
    return f.length > 0 ? f : allBranches
  }, [allBranches, filterCompany])

  const branchesForForm = useMemo(() => {
    const f = allBranches.filter((b) => !b.company_code || b.company_code === companyCode)
    return f.length > 0 ? f : allBranches
  }, [allBranches, companyCode])

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const res = await fetch("/api/v1/inv/icm110/options")
        if (!res.ok) return
        const d = await res.json()
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches) && d.branches.length > 0) setAllBranches(d.branches)
        if (Array.isArray(d.departments)) setDepartments(d.departments)
        if (Array.isArray(d.warehouses)) setWarehouses(d.warehouses)
        if (Array.isArray(d.colors)) setColors(d.colors)
        if (Array.isArray(d.movements)) setMovements(d.movements)
        if (d.lock_date_formatted) setLockDateFormatted(d.lock_date_formatted)
      } catch {
        // ใช้ค่าเริ่มต้น
      }
    }
    loadOptions()
  }, [])

  const fetchVouchers = useCallback(async () => {
    setLoadingList(true)
    setListError("")
    try {
      const qs = new URLSearchParams()
      qs.set("company_code", filterCompany)
      qs.set("branch_code", filterBranch)
      qs.set("doc_code", filterDocCode)
      if (filterWarehouse && filterWarehouse !== "ALL") qs.set("warehouse", filterWarehouse)
      if (filterPeriod.trim()) qs.set("period", filterPeriod.trim())
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (manageFilter !== "ALL") qs.set("manage_mode", manageFilter)
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())
      qs.set("limit", "500")

      const res = await fetch(`/api/v1/inv/icm110?${qs.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setListError(data.detail || "ไม่สามารถโหลดรายการเอกสารได้")
        return
      }
      setVouchers(Array.isArray(data.items) ? data.items : [])
      setTotalAmountSum(Number(data.total_amount_sum || 0))
      if (data.lock_date_formatted) setLockDateFormatted(data.lock_date_formatted)
      setPage(1)
      setSelectedRowIdx(0)
    } catch {
      setListError("ไม่สามารถโหลดข้อมูลรายการเอกสารได้")
    } finally {
      setLoadingList(false)
    }
  }, [
    filterCompany, filterBranch, filterDocCode, filterWarehouse,
    filterPeriod, dateFrom, dateTo, statusFilter, manageFilter, searchQuery,
  ])

  useEffect(() => {
    if (screen !== "LIST") return
    const timer = setTimeout(() => {
      fetchVouchers()
    }, 180)
    return () => clearTimeout(timer)
  }, [screen, fetchVouchers])

  const handleOpenCreate = useCallback(() => {
    const today = getTodayDmy()
    const dcd = filterDocCode !== "ALL" ? filterDocCode : "211"
    setFormMode("CREATE")
    setCompanyCode(filterCompany !== "ALL" ? filterCompany : "99")
    setBranchCode(filterBranch !== "ALL" ? filterBranch : "00")
    setDocCode(dcd)
    setEditingDocNo(0)
    setDocNoDisplay("ออกเลขเมื่อบันทึก")
    setDocDate(today)
    setPeriod(derivePeriodFromDmy(today))
    setDepartmentCode("")
    setDescription("")
    setRemarks1("")
    setRemarks2("")
    setRefDocNo("")
    setRefDocDate("")
    setTransportCost(0)
    setItems([createEmptyLine(dcd)])
    setCanEditCurrent(false)
    setCanCancelCurrent(false)
    setLoadedHeader(null)
    setFormError("")
    setErrorFields({})
    setScreen("FORM")
  }, [filterCompany, filterBranch, filterDocCode])

  const handleOpenDetail = useCallback(
    async (rec: Icm110VoucherSummary, requestedMode: "EDIT" | "VIEW", openPrintDirectly = false) => {
      setListError("")
      try {
        const qs = new URLSearchParams({
          company_code: rec.company_code || "99",
          branch_code: rec.branch_code || "00",
        })
        const res = await fetch(`/api/v1/inv/icm110/${encodeURIComponent(rec.doc_code)}/${rec.doc_no}?${qs.toString()}`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setListError(data.detail || "ไม่พบรายละเอียดเอกสาร")
          return
        }
        const h: Icm110HeaderInfo = data.header
        const rawItems: Array<Record<string, unknown>> = Array.isArray(data.items) ? data.items : []
        const effectiveMode: "EDIT" | "VIEW" =
          requestedMode === "EDIT" && h.can_edit ? "EDIT" : "VIEW"

        if (requestedMode === "EDIT" && !h.can_edit) {
          setListError(
            h.status === "I"
              ? `เอกสารเลขที่ ${formatDocNo(h.doc_no)} ถูกยกเลิกแล้ว เปิดในโหมดดูข้อมูลอย่างเดียว`
              : `เอกสารเลขที่ ${formatDocNo(h.doc_no)} อยู่ในงวดที่ปิดการบันทึกแล้ว เปิดในโหมดดูข้อมูลอย่างเดียว`
          )
        }

        setFormMode(effectiveMode)
        setCompanyCode(h.company_code)
        setBranchCode(h.branch_code)
        setDocCode(h.doc_code)
        setEditingDocNo(h.doc_no)
        setDocNoDisplay(formatDocNo(h.doc_no))
        setDocDate(h.doc_date_formatted)
        setPeriod(h.period)
        setDepartmentCode(h.department_code || "")
        setDescription(h.description || "")
        setRemarks1(h.remarks_1 || "")
        setRemarks2(h.remarks_2 || "")
        setRefDocNo(h.ref_doc_no || "")
        setRefDocDate(h.ref_doc_date_formatted || "")
        setTransportCost(Number(h.transport_cost || 0))
        setCanEditCurrent(Boolean(h.can_edit))
        setCanCancelCurrent(Boolean(h.can_cancel))
        setLoadedHeader(h)
        setFormError("")
        setErrorFields({})

        const mapped: Icm110LineItem[] = rawItems.map((r, i) => ({
          id: `ln-${r.seq_no || i}-${Date.now()}`,
          seq_no: Number(r.seq_no || (i + 1) * 10),
          status: (String(r.status || "A").toUpperCase() === "I" ? "I" : "A") as "A" | "I",
          orig_status: (String(r.status || "A").toUpperCase() === "I" ? "I" : "A") as "A" | "I",
          movement_code: String(r.movement_code || DEFAULT_MOV_BY_DOC[h.doc_code] || "11"),
          movement_name: String(r.movement_name || ""),
          from_whs: h.doc_code === "211" ? "" : String(r.from_whs || ""),
          to_whs: h.doc_code === "212" ? "" : String(r.to_whs || ""),
          item_code: String(r.item_code || ""),
          item_name: String(r.item_name || ""),
          color_code: String(r.color_code || ""),
          color_name: String(r.color_name || ""),
          serial_no: String(r.serial_no || ""),
          engine_no: String(r.engine_no || ""),
          serial_no_to: String(r.serial_no_to || ""),
          engine_no_to: String(r.engine_no_to || ""),
          unit: String(r.unit || "ชิ้น"),
          unit2: String(r.unit2 || ""),
          conv_factor: Number(r.conv_factor || 1),
          qty: Number(r.qty || 0),
          qty2: Number(r.qty2 || 0),
          unit_cost: Number(r.unit_cost || 0),
          unit_cost2: Number(r.unit_cost2 || 0),
          total_amount: Number(r.total_amount || 0),
          on_hand_qty: 0,
          on_hand_qty2: 0,
        }))
        setItems(mapped.length > 0 ? mapped : [createEmptyLine(h.doc_code)])
        setScreen("FORM")
        if (openPrintDirectly) {
          setPrintOpen(true)
        }
      } catch {
        setListError("เกิดข้อผิดพลาดในการโหลดรายละเอียดเอกสาร")
      }
    },
    []
  )

  const refreshLineBalance = useCallback(
    async (idx: number, overrideItem?: Partial<Icm110LineItem>) => {
      const cur = { ...items[idx], ...(overrideItem || {}) }
      if (!cur.item_code.trim()) return
      const soh = DCD_MOV_SOH[docCode]?.[cur.movement_code] || "+"
      const targetWhs = soh === "-" ? cur.from_whs : cur.to_whs
      try {
        const qs = new URLSearchParams({
          company_code: companyCode,
          item_code: cur.item_code.trim(),
          color_code: cur.color_code.trim(),
          serial_no: cur.serial_no.trim(),
          whs: targetWhs.trim(),
        })
        const res = await fetch(`/api/v1/inv/icm110/stock-balance?${qs.toString()}`)
        if (!res.ok) return
        const d = await res.json()
        const cvt = Number(d.conv_factor || 1)
        const oh1 = Number(d.on_hand_qty || 0)
        const oh2 = Number(d.on_hand_qty2 || 0)
        const ohCost = Number(d.on_hand_total_cost || 0)
        const avgUc = Number(d.avg_unit_cost || 0)

        setItems((prev) =>
          prev.map((row, i) => {
            if (i !== idx) return row
            const merged = { ...row, ...(overrideItem || {}) }
            let nextUc = merged.unit_cost
            let nextTot = merged.total_amount
            const isAutoCost =
              docCode === "212" || docCode === "221" || docCode === "222" || (docCode === "213" && soh === "-")
            if (isAutoCost) {
              if (merged.qty === oh1 && merged.qty2 === oh2 && ohCost > 0) {
                nextTot = Math.round(ohCost * 100) / 100
                const totQty = oh1 * cvt + oh2
                nextUc = totQty > 0 ? Math.round(((ohCost * cvt) / totQty) * 100) / 100 : 0
              } else {
                nextUc = avgUc
                nextTot = Math.round((merged.qty * avgUc + (merged.qty2 * avgUc) / cvt) * 100) / 100
              }
            } else if (nextUc === 0 && avgUc > 0) {
              nextUc = avgUc
              nextTot = Math.round((merged.qty * avgUc + (merged.qty2 * avgUc) / cvt) * 100) / 100
            }
            return {
              ...merged,
              item_name: d.item_name || merged.item_name,
              unit: d.unit || merged.unit,
              unit2: d.unit2 || "",
              conv_factor: cvt,
              on_hand_qty: oh1,
              on_hand_qty2: oh2,
              unit_cost: nextUc,
              total_amount: nextTot,
            }
          })
        )
      } catch {
        // คงค่าเดิม
      }
    },
    [items, docCode, companyCode]
  )

  const handleQtyOrCostChange = useCallback(
    (idx: number, field: "qty" | "qty2" | "unit_cost" | "total_amount", val: number) => {
      setErrorFields((prev) => ({ ...prev, items: false }))
      setFormError("")
      setItems((prev) =>
        prev.map((row, i) => {
          if (i !== idx) return row
          const next = { ...row, [field]: val }
          const cvt = Math.max(1, next.conv_factor || 1)
          const totQty = next.qty * cvt + next.qty2
          if (field === "total_amount") {
            next.unit_cost = totQty > 0 ? Math.round(((val * cvt) / totQty) * 100) / 100 : 0
          } else {
            next.total_amount = Math.round((next.qty * next.unit_cost + (next.qty2 * next.unit_cost) / cvt) * 100) / 100
          }
          return next
        })
      )
    },
    []
  )

  const handleNormalizeQtyBlur = useCallback((idx: number) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row
        const cvt = Math.max(1, row.conv_factor || 1)
        const norm = normalizeDualQty(row.qty, row.qty2, cvt)
        if (norm.qty1 === row.qty && norm.qty2 === row.qty2) return row
        const total_amount = Math.round((norm.qty1 * row.unit_cost + (norm.qty2 * row.unit_cost) / cvt) * 100) / 100
        return {
          ...row,
          qty: norm.qty1,
          qty2: norm.qty2,
          total_amount,
        }
      })
    )
  }, [])

  const handleSave = useCallback(async () => {
    setFormError("")
    setErrorFields({})

    if (!docDate.trim()) {
      setErrorFields({ docDate: true })
      setFormError("กรุณาระบุวันที่เอกสาร")
      return
    }
    if (!period.trim()) {
      setErrorFields({ period: true })
      setFormError("กรุณาระบุงวดบัญชี (ดด/ปป)")
      return
    }
    const validLines = items.filter((it) => it.item_code.trim().length > 0)
    if (validLines.length === 0) {
      setErrorFields({ items: true })
      setFormError("กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
      return
    }

    setSaving(true)
    try {
      const payload = {
        company_code: companyCode,
        branch_code: branchCode,
        doc_code: docCode,
        doc_date: docDate.trim(),
        period: period.trim(),
        department_code: departmentCode.trim(),
        description: description.trim(),
        remarks_1: remarks1.trim(),
        remarks_2: remarks2.trim(),
        ref_doc_no: refDocNo.trim(),
        ref_doc_date: refDocDate.trim(),
        transport_cost: transportCost || 0,
        items: validLines.map((ln) => ({
          seq_no: ln.seq_no,
          status: ln.status,
          movement_code: ln.movement_code,
          from_whs: ln.from_whs,
          to_whs: ln.to_whs,
          item_code: ln.item_code.trim(),
          color_code: ln.color_code.trim(),
          serial_no: ln.serial_no.trim(),
          serial_no_to: ln.serial_no_to.trim(),
          qty: ln.qty,
          qty2: ln.qty2,
          unit_cost: ln.unit_cost,
          total_amount: ln.total_amount,
        })),
      }

      const url =
        formMode === "EDIT" && editingDocNo > 0
          ? `/api/v1/inv/icm110/${encodeURIComponent(docCode)}/${editingDocNo}`
          : `/api/v1/inv/icm110`
      const res = await fetch(url, {
        method: formMode === "EDIT" ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = String(data.detail || "ไม่สามารถบันทึกเอกสารได้")
        if (msg.includes("วันที่")) setErrorFields({ docDate: true, period: true })
        else if (msg.includes("งวด")) setErrorFields({ period: true })
        else if (msg.includes("บริษัท")) setErrorFields({ companyCode: true })
        else if (msg.includes("สาขา")) setErrorFields({ branchCode: true })
        else setErrorFields({ items: true })
        setFormError(msg)
        return
      }

      setListSuccess(String(data.message || "บันทึกเอกสารเรียบร้อยแล้ว"))
      setScreen("LIST")
      await fetchVouchers()
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "ไม่สามารถบันทึกเอกสารได้")
    } finally {
      setSaving(false)
    }
  }, [
    docDate, period, items, companyCode, branchCode, docCode, departmentCode,
    description, remarks1, remarks2, refDocNo, refDocDate, transportCost,
    formMode, editingDocNo, fetchVouchers,
  ])

  const handleConfirmCancel = useCallback(async () => {
    if (!cancelTarget) return
    setCancelling(true)
    setCancelError("")
    try {
      const qs = new URLSearchParams({
        company_code: cancelTarget.company_code || "99",
        branch_code: cancelTarget.branch_code || "00",
      })
      const res = await fetch(
        `/api/v1/inv/icm110/${encodeURIComponent(cancelTarget.doc_code)}/${cancelTarget.doc_no}/cancel?${qs.toString()}`,
        { method: "POST" }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCancelError(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
        return
      }
      setCancelTarget(null)
      setListSuccess(data.message || `ยกเลิกเอกสารเลขที่ ${formatDocNo(cancelTarget.doc_no)} เรียบร้อยแล้ว`)
      setScreen("LIST")
      await fetchVouchers()
    } catch (e: unknown) {
      setCancelError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    } finally {
      setCancelling(false)
    }
  }, [cancelTarget, fetchVouchers])

  const totalPages = Math.max(1, Math.ceil(vouchers.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedVouchers = useMemo(
    () => vouchers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [vouchers, safePage]
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lookupKind || cancelTarget || printOpen) {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setLookupKind(null)
          setPrintOpen(false)
          if (!cancelling) setCancelTarget(null)
        } else if (e.key === "F3" && printOpen) {
          e.preventDefault()
          setPrintOpen(false)
        }
        return
      }
      if (screen === "LIST") {
        if (e.key === "F1") {
          e.preventDefault()
          handleOpenCreate()
        } else if (e.key === "F3") {
          e.preventDefault()
          handleExitProgram()
        } else if (e.key === "F5") {
          e.preventDefault()
          const sel = pagedVouchers[selectedRowIdx]
          if (sel) handleOpenDetail(sel, sel.can_edit ? "EDIT" : "VIEW")
        } else if (e.key === "F8") {
          e.preventDefault()
          const sel = pagedVouchers[selectedRowIdx]
          if (sel) handleOpenDetail(sel, "VIEW", true)
        } else if (e.key === "ArrowDown") {
          const tag = (e.target as HTMLElement)?.tagName
          if (tag === "INPUT" || tag === "SELECT") return
          e.preventDefault()
          setSelectedRowIdx((i) => Math.min(Math.max(0, pagedVouchers.length - 1), i + 1))
        } else if (e.key === "ArrowUp") {
          const tag = (e.target as HTMLElement)?.tagName
          if (tag === "INPUT" || tag === "SELECT") return
          e.preventDefault()
          setSelectedRowIdx((i) => Math.max(0, i - 1))
        } else if (e.key === "Enter") {
          const tag = (e.target as HTMLElement)?.tagName
          if (tag === "INPUT" || tag === "SELECT" || tag === "BUTTON") return
          const sel = pagedVouchers[selectedRowIdx]
          if (sel) {
            e.preventDefault()
            handleOpenDetail(sel, sel.can_edit ? "EDIT" : "VIEW")
          }
        }
      } else {
        if (e.key === "F9" && !e.shiftKey && !isReadOnly && !saving) {
          e.preventDefault()
          handleSave()
        } else if ((e.key === "F21" || (e.key === "F9" && e.shiftKey)) && !isReadOnly && formMode === "EDIT" && canCancelCurrent && loadedHeader) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget({
            ...loadedHeader,
            doc_code_name: loadedHeader.doc_code_name,
            movement_code: items[0]?.movement_code || "",
            movement_name: items[0]?.movement_name || "",
            from_whs: items[0]?.from_whs || "",
            from_whs_name: "",
            to_whs: items[0]?.to_whs || "",
            to_whs_name: "",
            item_count: items.length,
            total_qty: items.reduce((s, i) => s + i.qty, 0),
            total_amount: items.reduce((s, i) => s + i.total_amount, 0),
          })
        } else if (e.key === "F8" && formMode !== "CREATE") {
          e.preventDefault()
          setPrintOpen(true)
        } else if (e.key === "F12") {
          e.preventDefault()
          setScreen("LIST")
        } else if (e.key === "F3") {
          e.preventDefault()
          handleExitProgram()
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    lookupKind, cancelTarget, cancelling, printOpen, screen, pagedVouchers, selectedRowIdx,
    handleOpenCreate, handleExitProgram, handleOpenDetail, isReadOnly, saving, handleSave,
    formMode, canCancelCurrent, loadedHeader, items,
  ])

  const activeFormItems = useMemo(
    () => items.filter((i) => i.item_code.trim() && i.status !== "I"),
    [items]
  )
  const formTotalQty = useMemo(
    () => activeFormItems.reduce((sum, i) => sum + (Number(i.qty) || 0), 0),
    [activeFormItems]
  )
  const formTotalAmount = useMemo(
    () => activeFormItems.reduce((sum, i) => sum + (Number(i.total_amount) || 0), 0),
    [activeFormItems]
  )

  const currentLookupWhs = useMemo(() => {
    const ln = items[lookupRowIdx]
    if (!ln) return ""
    if (lookupKind === "SERIAL" && lookupSerialTarget === "SER2") return ""
    const soh = DCD_MOV_SOH[docCode]?.[ln.movement_code] || "+"
    return soh === "-" ? ln.from_whs : ln.to_whs
  }, [items, lookupRowIdx, lookupKind, lookupSerialTarget, docCode])

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background text-xs">
      {screen === "LIST" ? (
        <>
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
            {/* หัวหน้าจอภาษาไทยล้วน — ไม่มีปุ่มบนหัวหน้าจอ */}
            <div className="rounded-md border bg-card px-4 py-2.5 shadow-xs flex items-center gap-3 shrink-0">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
                <Package className="w-4 h-4 text-emerald-600" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  บันทึกรับ / เบิก / โอนสินค้าเข้าคลัง
                </h1>
                <p className="text-xs text-muted-foreground">
                  ทั้งหมด <span className="font-semibold text-foreground">{vouchers.length}</span> รายการ · มูลค่ารวม{" "}
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(totalAmountSum)}
                  </span>{" "}
                  บาท
                </p>
              </div>
            </div>

            <Icm110FilterBar
              companies={companies}
              branches={branchesForList}
              warehouses={warehouses}
              filterCompany={filterCompany}
              onFilterCompanyChange={setFilterCompany}
              filterBranch={filterBranch}
              onFilterBranchChange={setFilterBranch}
              filterPeriod={filterPeriod}
              onFilterPeriodChange={setFilterPeriod}
              filterDocCode={filterDocCode}
              onFilterDocCodeChange={setFilterDocCode}
              filterWarehouse={filterWarehouse}
              onFilterWarehouseChange={setFilterWarehouse}
              dateFrom={dateFrom}
              onDateFromChange={setDateFrom}
              dateTo={dateTo}
              onDateToChange={setDateTo}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              manageFilter={manageFilter}
              onManageFilterChange={setManageFilter}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              onShowAllDates={() => {
                setDateFrom("")
                setDateTo("")
                setFilterPeriod("")
              }}
              onResetFilters={() => {
                setFilterCompany("99")
                setFilterBranch("00")
                setFilterPeriod("")
                setFilterDocCode("ALL")
                setFilterWarehouse("ALL")
                setDateFrom(getMonthStartDmy())
                setDateTo(getTodayDmy())
                setStatusFilter("ALL")
                setManageFilter("ALL")
                setSearchQuery("")
              }}
              listError={listError}
              listSuccess={listSuccess}
              onDismissSuccess={() => setListSuccess("")}
            />

            {/* ตารางรายการเอกสาร (Scroll เฉพาะตาราง, 10 แถว/หน้า) */}
            <div className="rounded-md border bg-card shadow-xs flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 min-h-0 overflow-auto">
                <Table className="text-xs">
                  <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 shadow-xs">
                    <TableRow>
                      <TableHead className="w-10 text-center font-bold">#</TableHead>
                      <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                      <TableHead className="w-40 font-bold">ประเภทเอกสาร</TableHead>
                      <TableHead className="w-28 font-bold">เลขที่เอกสาร</TableHead>
                      <TableHead className="w-24 font-bold">วันที่เอกสาร</TableHead>
                      <TableHead className="w-32 font-bold">คลังต้นทาง</TableHead>
                      <TableHead className="w-32 font-bold">คลังปลายทาง</TableHead>
                      <TableHead className="w-24 text-right font-bold">จำนวนรวม</TableHead>
                      <TableHead className="w-28 text-right font-bold">มูลค่ารวม</TableHead>
                      <TableHead className="min-w-[160px] font-bold">คำอธิบาย</TableHead>
                      <TableHead className="w-36 text-center font-bold">การจัดการ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingList ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-muted-foreground">
                          กำลังโหลดข้อมูลรายการเอกสาร...
                        </TableCell>
                      </TableRow>
                    ) : pagedVouchers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-muted-foreground">
                          ไม่พบรายการเอกสารตามเงื่อนไขที่ระบุ
                        </TableCell>
                      </TableRow>
                    ) : (
                      pagedVouchers.map((rec, idx) => {
                        const rowNo = (safePage - 1) * PAGE_SIZE + idx + 1
                        const isSelected = idx === selectedRowIdx
                        const isCancelled = rec.status === "I"
                        return (
                          <TableRow
                            key={`${rec.company_code}-${rec.branch_code}-${rec.doc_code}-${rec.doc_no}`}
                            onClick={() => setSelectedRowIdx(idx)}
                            onDoubleClick={() => handleOpenDetail(rec, rec.can_edit ? "EDIT" : "VIEW")}
                            title="ดับเบิลคลิกเพื่อเปิดดูหรือแก้ไขเอกสาร"
                            className={cn(
                              "cursor-pointer transition-colors",
                              isSelected
                                ? "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                                : "hover:bg-slate-50 dark:hover:bg-slate-900/40",
                              isCancelled && "opacity-65"
                            )}
                          >
                            <TableCell className="text-center font-mono text-muted-foreground">{rowNo}</TableCell>
                            <TableCell className="text-center">
                              {isCancelled ? (
                                <Badge className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                  ยกเลิก
                                </Badge>
                              ) : (
                                <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                  ปกติ
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="font-medium">
                              <span className="font-mono text-muted-foreground mr-1">{rec.doc_code}</span>
                              {rec.doc_code_name}
                            </TableCell>
                            <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                              {formatDocNo(rec.doc_no)}
                            </TableCell>
                            <TableCell className="font-mono">{rec.doc_date_formatted}</TableCell>
                            <TableCell className="truncate max-w-[130px]">
                              {rec.from_whs ? `${rec.from_whs} ${rec.from_whs_name || ""}` : "-"}
                            </TableCell>
                            <TableCell className="truncate max-w-[130px]">
                              {rec.to_whs ? `${rec.to_whs} ${rec.to_whs_name || ""}` : "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              {rec.total_qty.toLocaleString("th-TH")}
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(rec.total_amount)}
                            </TableCell>
                            <TableCell className="truncate max-w-[180px] text-muted-foreground">
                              {rec.description || "-"}
                            </TableCell>
                            <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-center gap-1">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenDetail(rec, rec.can_edit ? "EDIT" : "VIEW")}
                                  className={cn(
                                    "h-6 px-2 text-[11px] gap-1",
                                    rec.can_edit
                                      ? "border-blue-300 text-blue-700 hover:bg-blue-50"
                                      : "border-slate-300 text-slate-600 hover:bg-slate-50"
                                  )}
                                >
                                  {rec.can_edit ? (
                                    <>
                                      <Edit3 className="w-3 h-3" /> แก้ไข
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3 h-3" /> ดูข้อมูล
                                    </>
                                  )}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  title="พิมพ์เอกสาร (F8)"
                                  onClick={() => handleOpenDetail(rec, "VIEW", true)}
                                  className="h-7 w-7 p-0 text-emerald-600 hover:bg-emerald-100"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </Button>
                                {rec.can_cancel && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    title="ยกเลิกเอกสาร"
                                    onClick={() => {
                                      setCancelError("")
                                      setCancelTarget(rec)
                                    }}
                                    className="h-7 w-7 p-0 text-rose-600 hover:bg-rose-100"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
              {/* แถบแบ่งหน้าตาราง แสดงหน้าละ 10 แถว */}
              <div className="px-4 py-1.5 border-t bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
                <div className="text-muted-foreground">
                  ทั้งหมด <span className="font-semibold text-foreground">{vouchers.length}</span> รายการ (หน้าละ {PAGE_SIZE} แถว) · มูลค่ารวม{" "}
                  <span className="font-mono font-bold text-foreground">{formatCurrency(totalAmountSum)}</span> บาท
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground mr-1">
                    หน้า <span className="font-semibold text-foreground">{safePage}</span> / {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1))
                      setSelectedRowIdx(0)
                    }}
                    className="h-7 w-7 p-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1))
                      setSelectedRowIdx(0)
                    }}
                    className="h-7 w-7 p-0"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* แถบคำสั่งด้านล่างแถวเดียวของหน้าจอหลัก */}
          <div className="px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <span className="text-[11px] text-muted-foreground mr-4 min-w-0">
              ดับเบิลคลิกแถวในตารางเพื่อดูข้อมูลหรือแก้ไขเอกสาร · พิมพ์ (F8) · แก้ไข (F5)
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                onClick={handleOpenCreate}
                className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มเอกสาร (F1)</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExitProgram}
                className="h-7 px-3 text-xs gap-1.5 shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>ออก (F3)</span>
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
            {/* หัวหน้าจอฟอร์ม (ไม่มีป้าย ENTRY และไม่มีแถบสีดำ) */}
            <div className="rounded-md border bg-card px-4 py-2 shadow-xs flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {formMode === "CREATE"
                      ? "สร้างเอกสารรับ / เบิก / โอนสินค้าเข้าคลัง"
                      : formMode === "EDIT"
                      ? `แก้ไขเอกสารเลขที่ ${formatDocNo(editingDocNo)}`
                      : `รายละเอียดเอกสารเลขที่ ${formatDocNo(editingDocNo)}`}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {formMode === "VIEW"
                      ? "โหมดดูข้อมูลอย่างเดียว — เอกสารไม่สามารถแก้ไขได้"
                      : "กรอกข้อมูลหัวเอกสารและรายการสินค้าให้ครบถ้วนแล้วกดบันทึก"}
                  </div>
                </div>
              </div>
              <Badge variant={formMode === "VIEW" ? "secondary" : "default"} className="text-xs">
                {formMode === "CREATE" ? "สร้างเอกสารใหม่" : formMode === "EDIT" ? "กำลังแก้ไขข้อมูล" : "ดูข้อมูลอย่างเดียว"}
              </Badge>
            </div>

            <Icm110HeaderCard
              mode={formMode}
              isReadOnly={isReadOnly}
              companies={companies}
              branches={branchesForForm}
              departments={departments}
              companyCode={companyCode}
              onCompanyChange={(v) => {
                setCompanyCode(v)
                setErrorFields((prev) => ({ ...prev, companyCode: false }))
              }}
              branchCode={branchCode}
              onBranchChange={(v) => {
                setBranchCode(v)
                setErrorFields((prev) => ({ ...prev, branchCode: false }))
              }}
              docCode={docCode}
              onDocCodeChange={(nextDcd) => {
                setDocCode(nextDcd)
                const defMov = DEFAULT_MOV_BY_DOC[nextDcd] || "11"
                setItems([createEmptyLine(nextDcd).movement_code ? { ...createEmptyLine(nextDcd), movement_code: defMov } : createEmptyLine(nextDcd)])
                setFormError("")
                setErrorFields({})
              }}
              docNoDisplay={docNoDisplay}
              period={period}
              onPeriodChange={(v) => {
                setPeriod(v)
                setErrorFields((prev) => ({ ...prev, period: false }))
                setFormError("")
              }}
              docDate={docDate}
              onDocDateChange={(v) => {
                setDocDate(v)
                setPeriod(derivePeriodFromDmy(v))
                setErrorFields((prev) => ({ ...prev, docDate: false, period: false }))
                setFormError("")
              }}
              departmentCode={departmentCode}
              onDepartmentChange={setDepartmentCode}
              description={description}
              onDescriptionChange={setDescription}
              remarks1={remarks1}
              onRemarks1Change={setRemarks1}
              remarks2={remarks2}
              onRemarks2Change={setRemarks2}
              refDocNo={refDocNo}
              onRefDocNoChange={setRefDocNo}
              refDocDate={refDocDate}
              onRefDocDateChange={setRefDocDate}
              transportCost={transportCost}
              onTransportCostChange={setTransportCost}
              lockDateFormatted={lockDateFormatted}
              formError={formError}
              errorFields={errorFields}
            />

            <Icm110ItemsTable
              mode={formMode}
              isReadOnly={isReadOnly}
              docCode={docCode}
              items={items}
              movements={movements}
              warehouses={warehouses}
              hasItemsError={Boolean(errorFields.items)}
              onAddLine={() => setItems((prev) => [...prev, createEmptyLine(docCode)])}
              onUpdateItem={(idx, patch) => {
                setErrorFields((prev) => ({ ...prev, items: false }))
                setFormError("")
                setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
              }}
              onRemoveOrToggleLine={(idx) => {
                setItems((prev) => {
                  const row = prev[idx]
                  if (formMode === "EDIT" && row?.seq_no) {
                    if (row.orig_status === "I") return prev
                    const nextSt: "A" | "I" = row.status === "I" ? "A" : "I"
                    return prev.map((r, i) => (i === idx ? { ...r, status: nextSt } : r))
                  }
                  return prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)
                })
              }}
              onItemBlur={(idx) => refreshLineBalance(idx)}
              onWhsChange={(idx, field, val) => {
                setErrorFields((prev) => ({ ...prev, items: false }))
                setFormError("")
                setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)))
                refreshLineBalance(idx, { [field]: val })
              }}
              onQtyOrCostChange={handleQtyOrCostChange}
              onNormalizeQtyBlur={handleNormalizeQtyBlur}
              onOpenProductLookup={(idx) => {
                setLookupRowIdx(idx)
                setLookupKind("PRODUCT")
              }}
              onOpenColorLookup={(idx) => {
                setLookupRowIdx(idx)
                setLookupKind("COLOR")
              }}
              onOpenSerialLookup={(idx, target) => {
                setLookupRowIdx(idx)
                setLookupSerialTarget(target)
                setLookupKind("SERIAL")
              }}
            />

            {/* แถบสรุปยอดท้ายตาราง */}
            <div className="rounded-md border bg-card px-4 py-2 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs shrink-0">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                รวมรายการปกติ <span className="font-mono text-foreground">{activeFormItems.length}</span> รายการ · จำนวนรวม{" "}
                <span className="font-mono text-foreground">{formTotalQty.toLocaleString("th-TH")}</span> หน่วย ·{" "}
                <span className="text-blue-700 dark:text-blue-400">({thaiBahtText(formTotalAmount)})</span>
              </div>
              <div>
                <span className="text-muted-foreground mr-1.5">มูลค่ารวมทั้งสิ้น:</span>
                <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(formTotalAmount)} บาท
                </span>
              </div>
            </div>
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวของหน้าจอฟอร์ม */}
          <div className="px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <div className="flex items-center gap-2 shrink-0">
              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSave}
                  className="h-7 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{saving ? "กำลังบันทึก..." : formMode === "EDIT" ? "บันทึกการแก้ไข (F9)" : "บันทึกเอกสาร (F9)"}</span>
                </Button>
              )}

              {isReadOnly && canEditCurrent && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setFormMode("EDIT")}
                  className="h-7 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>แก้ไขเอกสาร</span>
                </Button>
              )}

              {formMode !== "CREATE" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPrintOpen(true)}
                  className="h-7 px-3 text-xs gap-1.5 font-semibold"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-600" />
                  <span>พิมพ์เอกสาร (F8)</span>
                </Button>
              )}

              {!isReadOnly && formMode === "EDIT" && canCancelCurrent && loadedHeader && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelError("")
                    setCancelTarget({
                      ...loadedHeader,
                      movement_code: items[0]?.movement_code || "",
                      movement_name: items[0]?.movement_name || "",
                      from_whs: items[0]?.from_whs || "",
                      from_whs_name: "",
                      to_whs: items[0]?.to_whs || "",
                      to_whs_name: "",
                      item_count: items.length,
                      total_qty: formTotalQty,
                      total_amount: formTotalAmount,
                    })
                  }}
                  className="h-7 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 gap-1.5 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>ยกเลิกเอกสาร (F21)</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScreen("LIST")}
                className="h-7 px-3 text-xs gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับหน้ารายการ (F12)</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExitProgram}
                className="h-7 px-3 text-xs gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>ออก (F3)</span>
              </Button>
            </div>
          </div>
        </>
      )}

      <Icm110LookupModal
        kind={lookupKind}
        companyCode={companyCode}
        whsCode={currentLookupWhs}
        colors={colors}
        inStockOnlyDefault={
          lookupKind === "SERIAL" &&
          lookupSerialTarget === "SER1" &&
          (docCode === "212" || docCode === "221" || docCode === "222")
        }
        onClose={() => setLookupKind(null)}
        onSelectProduct={(pr: ProductLookupItem) => {
          const patch: Partial<Icm110LineItem> = {
            item_code: pr.item_code,
            item_name: pr.item_name,
            unit: pr.unit || "ชิ้น",
            unit2: pr.unit2 || "",
            conv_factor: pr.conv_factor || 1,
            on_hand_qty: pr.on_hand_qty || 0,
            on_hand_qty2: pr.on_hand_qty2 || 0,
          }
          setItems((prev) => prev.map((r, i) => (i === lookupRowIdx ? { ...r, ...patch } : r)))
          setLookupKind(null)
          refreshLineBalance(lookupRowIdx, patch)
        }}
        onSelectSerial={(sr: SerialLookupItem) => {
          if (lookupSerialTarget === "SER2") {
            setItems((prev) =>
              prev.map((r, i) =>
                i === lookupRowIdx
                  ? { ...r, serial_no_to: sr.serial_no, engine_no_to: sr.engine_no || "" }
                  : r
              )
            )
            setLookupKind(null)
            return
          }
          const patch: Partial<Icm110LineItem> = {
            serial_no: sr.serial_no,
            engine_no: sr.engine_no || "",
            item_code: sr.item_code || items[lookupRowIdx]?.item_code || "",
            item_name: sr.item_name || items[lookupRowIdx]?.item_name || "",
            color_code: sr.color_code || items[lookupRowIdx]?.color_code || "",
            color_name: sr.color_name || items[lookupRowIdx]?.color_name || "",
          }
          if (sr.current_whs && (docCode === "212" || docCode === "221" || docCode === "222")) {
            patch.from_whs = sr.current_whs
          }
          setItems((prev) => prev.map((r, i) => (i === lookupRowIdx ? { ...r, ...patch } : r)))
          setLookupKind(null)
          refreshLineBalance(lookupRowIdx, patch)
        }}
        onSelectColor={(cl: LookupOption) => {
          const patch: Partial<Icm110LineItem> = { color_code: cl.code, color_name: cl.name }
          setItems((prev) => prev.map((r, i) => (i === lookupRowIdx ? { ...r, ...patch } : r)))
          setLookupKind(null)
          refreshLineBalance(lookupRowIdx, patch)
        }}
      />

      <Icm110CancelModal
        target={cancelTarget}
        cancelling={cancelling}
        error={cancelError}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <Icm110PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        header={loadedHeader}
        items={items}
        warehouses={warehouses}
        onMarkedPrinted={() => {
          setLoadedHeader((prev) => (prev ? { ...prev, is_printed: true } : prev))
          fetchVouchers()
        }}
      />
    </div>
  )
}
