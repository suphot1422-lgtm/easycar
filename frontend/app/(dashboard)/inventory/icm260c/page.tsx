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
  Plus,
  Printer,
  RefreshCw,
  Truck,
  XCircle,
} from "lucide-react"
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
import { cn, formatCurrency, formatDocNo } from "@/lib/utils"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  BranchOption,
  Icm260GlLine,
  Icm260VoucherDetail,
  Icm260VoucherRecord,
  LookupOption,
  PendingGd2ItemLine,
  PendingGd2Vehicle,
  branchToWhs,
  deriveGlPeriodFromDmy,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Icm260FilterBar } from "./Icm260FilterBar"
import { Icm260HeaderCard } from "./Icm260HeaderCard"
import { Icm260DetailTabs, Icm260TabKey } from "./Icm260DetailTabs"
import {
  Icm260CancelDialog,
  Icm260PendingChassisModal,
  Icm260WhsLookupModal,
} from "./Icm260Modals"
import { Icm260PrintModal } from "./Icm260PrintModal"

const PAGE_SIZE = 10

export default function Icm260InterbranchTransferInPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")
  const [activeTab, setActiveTab] = useState<Icm260TabKey>("ITEMS")

  // ข้อมูลรหัสพื้นฐาน
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [allBranches, setAllBranches] = useState<BranchOption[]>([
    { code: "00", company_code: "99", name: "สำนักงานใหญ่", target_whs: "W00" },
  ])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [colors, setColors] = useState<LookupOption[]>([])
  const [docCodes, setDocCodes] = useState<LookupOption[]>([
    { code: "221", name: "โอนสินค้าระหว่างคลัง" },
  ])
  const [pendingVehicles, setPendingVehicles] = useState<PendingGd2Vehicle[]>([])
  const [loadingPending, setLoadingPending] = useState(false)

  // ตัวกรองหน้ารายการ (Screen 1)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("ALL")
  const [filterGlPeriod, setFilterGlPeriod] = useState("")
  const [filterDocCode, setFilterDocCode] = useState("ALL")
  const [filterFromWhs, setFilterFromWhs] = useState("ALL")
  const [filterToWhs, setFilterToWhs] = useState("ALL")
  const [dateFrom, setDateFrom] = useState<string>(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDmy())
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [actionModeFilter, setActionModeFilter] = useState<"ALL" | "EDITABLE" | "VIEW_ONLY">("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [vouchers, setVouchers] = useState<Icm260VoucherRecord[]>([])
  const [totalCostSum, setTotalCostSum] = useState(0)
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState("")
  const [listSuccess, setListSuccess] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIdx, setSelectedRowIdx] = useState(0)

  // สถานะฟอร์ม (Screen 2)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [docCode, setDocCode] = useState("221")
  const [period, setPeriod] = useState(() => deriveGlPeriodFromDmy(getTodayDmy()))
  const [docNoDisplay, setDocNoDisplay] = useState("(รันอัตโนมัติ)")
  const [editingDocNo, setEditingDocNo] = useState(0)
  const [docDate, setDocDate] = useState(() => getTodayDmy())
  const [docDateThai, setDocDateThai] = useState("")
  const [frameNo, setFrameNo] = useState("")
  const [engineNo, setEngineNo] = useState("")
  const [colorCode, setColorCode] = useState("")
  const [fromWhs, setFromWhs] = useState("")
  const [toWhs, setToWhs] = useState("W00")
  const [refDocNo, setRefDocNo] = useState("")
  const [refDocDate, setRefDocDate] = useState("")
  const [freightAmount, setFreightAmount] = useState(0)
  const [remarks1, setRemarks1] = useState("")
  const [remarks2, setRemarks2] = useState("")
  const [description, setDescription] = useState("")
  const [items, setItems] = useState<PendingGd2ItemLine[]>([])
  const [selectedVehicles, setSelectedVehicles] = useState<PendingGd2Vehicle[]>([])
  const [originalEditVehicle, setOriginalEditVehicle] = useState<PendingGd2Vehicle | null>(null)
  const [glEntries, setGlEntries] = useState<Icm260GlLine[]>([])

  const [canEditCurrent, setCanEditCurrent] = useState(false)
  const [canCancelCurrent, setCanCancelCurrent] = useState(false)
  const [lockReason, setLockReason] = useState("")
  const [currentRecordForCancel, setCurrentRecordForCancel] = useState<Icm260VoucherRecord | null>(null)
  const [isPrinted, setIsPrinted] = useState(false)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  const [pendingModalOpen, setPendingModalOpen] = useState(false)
  const [whsModalOpen, setWhsModalOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<Icm260VoucherRecord | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState("")
  const [printOpen, setPrintOpen] = useState(false)

  const isReadOnly = formMode === "VIEW"

  const clearFieldError = useCallback((field: string) => {
    setErrorFields((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    setFormError("")
  }, [])

  const branchesForList = useMemo(() => {
    const filtered = allBranches.filter((b) => filterCompany === "ALL" || b.company_code === filterCompany)
    return filtered.length > 0 ? filtered : allBranches
  }, [allBranches, filterCompany])

  const branchesForForm = useMemo(() => {
    const filtered = allBranches.filter((b) => b.company_code === companyCode)
    return filtered.length > 0 ? filtered : allBranches
  }, [allBranches, companyCode])

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const res = await fetch("/api/v1/inv/icm260/options")
        if (!res.ok) return
        const d = await res.json()
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches) && d.branches.length > 0) setAllBranches(d.branches)
        if (Array.isArray(d.warehouses)) setWarehouses(d.warehouses)
        if (Array.isArray(d.colors)) setColors(d.colors)
        if (Array.isArray(d.doc_codes) && d.doc_codes.length > 0) setDocCodes(d.doc_codes)
      } catch {
        // คงค่าเริ่มต้นหากเครือข่ายขัดข้อง
      }
    }
    loadOptions()
  }, [])


  const fetchPendingGd2 = useCallback(async (cmp: string, twh: string) => {
    setLoadingPending(true)
    try {
      const qs = new URLSearchParams({ company_code: cmp || "99" })
      if (twh) qs.set("to_whs", twh)
      const res = await fetch(`/api/v1/inv/icm260/pending-gd2?${qs.toString()}`)
      if (res.ok) {
        const d = await res.json()
        setPendingVehicles(Array.isArray(d.items) ? d.items : [])
      }
    } catch {
      setPendingVehicles([])
    } finally {
      setLoadingPending(false)
    }
  }, [])

  const fetchNextDocPreview = useCallback(async (cmp: string, brn: string, dcd: string, dt: string) => {
    try {
      const qs = new URLSearchParams({ company_code: cmp, branch_code: brn, doc_code: dcd, doc_date: dt })
      const res = await fetch(`/api/v1/inv/icm260/next-doc-no?${qs.toString()}`)
      if (res.ok) {
        const d = await res.json()
        setDocNoDisplay(d.next_doc_no_formatted || "(รันอัตโนมัติ)")
      }
    } catch {
      setDocNoDisplay("(รันอัตโนมัติ)")
    }
  }, [])

  const fetchVouchers = useCallback(
    async (resetPage = false) => {
      setLoadingList(true)
      setListError("")
      try {
        const qs = new URLSearchParams({
          company_code: filterCompany,
          branch_code: filterBranch,
          doc_code: filterDocCode,
          from_whs: filterFromWhs,
          to_whs: filterToWhs,
          status: statusFilter,
          action_mode: actionModeFilter,
          limit: "500",
        })
        if (filterGlPeriod.trim()) qs.set("gl_period", filterGlPeriod.trim())
        if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
        if (dateTo.trim()) qs.set("date_to", dateTo.trim())
        if (searchQuery.trim()) qs.set("search", searchQuery.trim())

        const res = await fetch(`/api/v1/inv/icm260?${qs.toString()}`)
        const d = await res.json()
        if (!res.ok) {
          setListError(d.detail || "ไม่สามารถโหลดรายการเอกสารได้")
          return
        }
        setVouchers(Array.isArray(d.items) ? d.items : [])
        setTotalCostSum(Number(d.total_amount || 0))
        if (resetPage) {
          setPage(1)
          setSelectedRowIdx(0)
        }
      } catch {
        setListError("ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์เพื่อดึงรายการเอกสารได้")
      } finally {
        setLoadingList(false)
      }
    },
    [
      filterCompany, filterBranch, filterGlPeriod, filterDocCode,
      filterFromWhs, filterToWhs, dateFrom, dateTo, statusFilter, actionModeFilter, searchQuery,
    ]
  )

  useEffect(() => {
    const t = setTimeout(() => {
      fetchVouchers(true)
    }, 180)
    return () => clearTimeout(t)
  }, [fetchVouchers])

  const handleOpenCreate = useCallback(() => {
    const today = getTodayDmy()
    const cmp = filterCompany === "ALL" ? "99" : filterCompany
    const brn = filterBranch === "ALL" ? "00" : filterBranch
    const target = branchToWhs(brn)
    setFormMode("CREATE")
    setActiveTab("ITEMS")
    setCompanyCode(cmp)
    setBranchCode(brn)
    setDocCode("221")
    setDocDate(today)
    setDocDateThai("")
    setPeriod(deriveGlPeriodFromDmy(today))
    setEditingDocNo(0)
    setFrameNo("")
    setEngineNo("")
    setColorCode("")
    setFromWhs("")
    setToWhs(target)
    setRefDocNo("")
    setRefDocDate("")
    setFreightAmount(0)
    setRemarks1("")
    setRemarks2("")
    setDescription("")
    setItems([])
    setSelectedVehicles([])
    setOriginalEditVehicle(null)
    setGlEntries([])
    setCanEditCurrent(false)
    setCanCancelCurrent(false)
    setLockReason("")
    setCurrentRecordForCancel(null)
    setIsPrinted(false)
    setFormError("")
    setErrorFields({})
    setScreen("FORM")
    fetchNextDocPreview(cmp, brn, "221", today)
    fetchPendingGd2(cmp, target)
  }, [filterCompany, filterBranch, fetchNextDocPreview, fetchPendingGd2])

  const handleOpenDetail = useCallback(
    async (rec: Icm260VoucherRecord, targetMode: "EDIT" | "VIEW", openPrint = false) => {
      setFormError("")
      setErrorFields({})
      try {
        const qs = new URLSearchParams({ company_code: rec.company_code, branch_code: rec.branch_code })
        const res = await fetch(
          `/api/v1/inv/icm260/${encodeURIComponent(rec.doc_code)}/${rec.doc_no}?${qs.toString()}`
        )
        const d: Icm260VoucherDetail & { detail?: string } = await res.json()
        if (!res.ok) {
          setListError(d.detail || "ไม่สามารถเปิดรายละเอียดเอกสารได้")
          return
        }
        setCompanyCode(d.company_code)
        setBranchCode(d.branch_code)
        setDocCode(d.doc_code)
        setEditingDocNo(d.doc_no)
        setDocNoDisplay(d.doc_no_formatted)
        setDocDate(d.doc_date_formatted)
        setDocDateThai(d.doc_date_thai || "")
        setPeriod(d.period || deriveGlPeriodFromDmy(d.doc_date_formatted))
        setFrameNo(d.frame_no)
        setEngineNo(d.engine_no)
        setColorCode(d.color_code)
        setFromWhs(d.from_whs)
        setToWhs(d.to_whs)
        setRefDocNo(d.ref_doc_no)
        setRefDocDate(d.ref_doc_date_formatted)
        setFreightAmount(Number(d.freight_amount || 0))
        setRemarks1(d.remarks_1 || "")
        setRemarks2(d.remarks_2 || "")
        setDescription(d.description || "")
        const dItems = Array.isArray(d.items) ? d.items : []
        const savedVehicle: PendingGd2Vehicle = {
          company_code: d.company_code,
          frame_no: d.frame_no,
          engine_no: d.engine_no,
          color_code: d.color_code,
          color_name: d.color_name,
          from_whs: d.from_whs,
          from_whs_name: d.from_whs_name,
          to_whs: d.to_whs,
          to_whs_name: d.to_whs_name,
          ref_doc_no: d.ref_doc_no,
          ref_doc_date: d.ref_doc_date,
          ref_doc_date_formatted: d.ref_doc_date_formatted,
          freight_amount: Number(d.freight_amount || 0),
          reserve_status: "",
          total_qty: Number(d.total_qty || dItems.length || 1),
          total_cost: Number(d.total_cost || 0),
          items: dItems,
        }
        setItems(dItems)
        setSelectedVehicles(d.frame_no ? [savedVehicle] : [])
        setOriginalEditVehicle(d.frame_no ? savedVehicle : null)
        setGlEntries(Array.isArray(d.gl_entries) ? d.gl_entries : [])
        setCanEditCurrent(Boolean(d.can_edit))
        setCanCancelCurrent(Boolean(d.can_cancel))
        setLockReason(d.lock_reason || "")
        setCurrentRecordForCancel(rec)
        setIsPrinted(Boolean(d.is_printed))
        const nextMode = targetMode === "EDIT" && d.can_edit ? "EDIT" : "VIEW"
        setFormMode(nextMode)
        setActiveTab("ITEMS")
        setScreen("FORM")
        if (nextMode === "EDIT") {
          fetchPendingGd2(d.company_code, d.to_whs)
        }
        if (openPrint) setPrintOpen(true)
      } catch {
        setListError("เกิดข้อผิดพลาดในการโหลดรายละเอียดเอกสาร")
      }
    },
    [fetchPendingGd2]
  )

  const displayPendingVehicles = useMemo<PendingGd2Vehicle[]>(() => {
    if (formMode === "EDIT" && originalEditVehicle) {
      const origKey = originalEditVehicle.frame_no.trim().toUpperCase()
      const rest = pendingVehicles.filter((v) => v.frame_no.trim().toUpperCase() !== origKey)
      return [originalEditVehicle, ...rest]
    }
    return pendingVehicles
  }, [formMode, originalEditVehicle, pendingVehicles])

  const selectedTotals = useMemo(() => {
    const count = selectedVehicles.length
    const cost = selectedVehicles.reduce((s, v) => s + (Number(v.total_cost) || 0), 0)
    const freight = selectedVehicles.reduce((s, v) => s + (Number(v.freight_amount) || 0), 0)
    return {
      count,
      cost: Math.round(cost * 100) / 100,
      freight: Math.round(freight * 100) / 100,
    }
  }, [selectedVehicles])

  const syncHeaderFromSelection = useCallback((nextList: PendingGd2Vehicle[]) => {
    setErrorFields({})
    setFormError("")
    if (nextList.length === 0) {
      setFrameNo("")
      setEngineNo("")
      setColorCode("")
      setFromWhs("")
      setRefDocNo("")
      setRefDocDate("")
      setFreightAmount(0)
      setDescription("")
      setItems([])
      return
    }
    const first = nextList[0]
    const totalFreight = nextList.reduce((s, v) => s + (Number(v.freight_amount) || 0), 0)
    setFrameNo(first.frame_no)
    setEngineNo(first.engine_no)
    setColorCode(first.color_code)
    setFromWhs(first.from_whs)
    if (first.to_whs) setToWhs(first.to_whs)
    setRefDocNo(nextList.length === 1 ? first.ref_doc_no : `${nextList.length} คัน`)
    setRefDocDate(nextList.length === 1 ? first.ref_doc_date_formatted : first.ref_doc_date_formatted || "")
    setFreightAmount(Math.round(totalFreight * 100) / 100)
    setDescription(
      nextList.length === 1
        ? `Rec. From ${first.to_whs},${first.from_whs}`
        : `รับโอนระหว่างสาขาเข้าคลัง ${first.to_whs || toWhs}`
    )
    setItems(nextList.flatMap((v) => v.items || []))
  }, [toWhs])

  const handleToggleVehicle = useCallback(
    (v: PendingGd2Vehicle) => {
      if (isReadOnly) return
      const key = v.frame_no.trim().toUpperCase()
      setSelectedVehicles((prev) => {
        const exists = prev.some((x) => x.frame_no.trim().toUpperCase() === key)
        let next: PendingGd2Vehicle[]
        if (formMode === "EDIT") {
          next = exists ? [] : [v]
        } else {
          next = exists ? prev.filter((x) => x.frame_no.trim().toUpperCase() !== key) : [...prev, v]
        }
        syncHeaderFromSelection(next)
        return next
      })
    },
    [isReadOnly, formMode, syncHeaderFromSelection]
  )

  const handleToggleAllVisible = useCallback(
    (visible: PendingGd2Vehicle[], checked: boolean) => {
      if (isReadOnly || formMode === "EDIT") return
      const visKeys = new Set(visible.map((v) => v.frame_no.trim().toUpperCase()))
      setSelectedVehicles((prev) => {
        let next: PendingGd2Vehicle[]
        if (!checked) {
          next = prev.filter((x) => !visKeys.has(x.frame_no.trim().toUpperCase()))
        } else {
          const curKeys = new Set(prev.map((x) => x.frame_no.trim().toUpperCase()))
          next = [...prev, ...visible.filter((v) => !curKeys.has(v.frame_no.trim().toUpperCase()))]
        }
        syncHeaderFromSelection(next)
        return next
      })
    },
    [isReadOnly, formMode, syncHeaderFromSelection]
  )

  const applyPendingVehicle = useCallback(
    (v: PendingGd2Vehicle) => {
      if (isReadOnly) return
      const key = v.frame_no.trim().toUpperCase()
      setSelectedVehicles((prev) => {
        const next =
          formMode === "EDIT"
            ? [v]
            : prev.some((x) => x.frame_no.trim().toUpperCase() === key)
              ? prev
              : [...prev, v]
        syncHeaderFromSelection(next)
        return next
      })
    },
    [isReadOnly, formMode, syncHeaderFromSelection]
  )


  const handleSaveDocument = useCallback(async () => {
    const errs: Record<string, boolean> = {}
    if (!docDate.trim()) errs.docDate = true
    if (!period.trim()) errs.period = true
    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      setFormError("กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน (วันที่รับเข้า, งวดบัญชี)")
      return
    }
    if (selectedVehicles.length === 0) {
      setErrorFields({ items: true })
      setFormError("กรุณาติ๊กเลือกรถยนต์ค้างรับจากตารางด้านล่างอย่างน้อย 1 คัน")
      return
    }

    setSaving(true)
    setFormError("")
    try {
      if (formMode === "EDIT") {
        const v = selectedVehicles[0]
        const payload = {
          company_code: companyCode,
          branch_code: branchCode,
          doc_code: docCode,
          period,
          doc_date: docDate,
          frame_no: v.frame_no.trim().toUpperCase(),
          engine_no: (v.engine_no || "").trim(),
          color_code: (v.color_code || colorCode).trim(),
          from_whs: (v.from_whs || fromWhs).trim(),
          to_whs: (v.to_whs || toWhs).trim(),
          ref_doc_no: (v.ref_doc_no || "").trim(),
          ref_doc_date: (v.ref_doc_date_formatted || "").trim(),
          freight_amount: Number(v.freight_amount || 0),
          remarks_1: remarks1.trim(),
          remarks_2: remarks2.trim(),
          description: description.trim() || `Rec. From ${v.to_whs || toWhs},${v.from_whs || fromWhs}`,
        }
        const res = await fetch(`/api/v1/inv/icm260/${encodeURIComponent(docCode)}/${editingDocNo}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        const d = await res.json()
        if (!res.ok) {
          setFormError(d.detail || "บันทึกการแก้ไขไม่สำเร็จ")
          return
        }
        setListSuccess(d.message || "บันทึกการแก้ไขเอกสารสำเร็จแล้ว")
        const savedNo = Number(d.doc_no || editingDocNo)
        setEditingDocNo(savedNo)
        setDocNoDisplay(formatDocNo(savedNo))
        setScreen("LIST")
        fetchVouchers(false)
        return
      }

      const savedDocNos: string[] = []
      for (const v of selectedVehicles) {
        const targetWhs = (v.to_whs || toWhs).trim()
        const srcWhs = (v.from_whs || fromWhs).trim()
        const payload = {
          company_code: companyCode,
          branch_code: branchCode,
          doc_code: docCode,
          period,
          doc_date: docDate,
          frame_no: v.frame_no.trim().toUpperCase(),
          engine_no: (v.engine_no || "").trim(),
          color_code: (v.color_code || "").trim(),
          from_whs: srcWhs,
          to_whs: targetWhs,
          ref_doc_no: (v.ref_doc_no || "").trim(),
          ref_doc_date: (v.ref_doc_date_formatted || "").trim(),
          freight_amount: Number(v.freight_amount || 0),
          remarks_1: remarks1.trim(),
          remarks_2: remarks2.trim(),
          description:
            selectedVehicles.length === 1 && description.trim()
              ? description.trim()
              : `Rec. From ${targetWhs},${srcWhs}`,
        }
        const res = await fetch("/api/v1/inv/icm260", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        const d = await res.json()
        if (!res.ok) {
          setFormError(
            savedDocNos.length > 0
              ? `บันทึกสำเร็จแล้ว ${savedDocNos.length} คัน (${savedDocNos.join(", ")}) แต่คัสซี ${v.frame_no} ไม่สำเร็จ: ${d.detail || "เกิดข้อผิดพลาด"}`
              : `คัสซี ${v.frame_no}: ${d.detail || "บันทึกเอกสารไม่สำเร็จ"}`
          )
          if (savedDocNos.length > 0) {
            fetchVouchers(false)
            fetchPendingGd2(companyCode, toWhs)
          }
          return
        }
        savedDocNos.push(formatDocNo(Number(d.doc_no || 0)))
      }

      setListSuccess(
        savedDocNos.length === 1
          ? `บันทึกรับโอนระหว่างสาขา เลขที่ ${savedDocNos[0]} สำเร็จแล้ว`
          : `บันทึกรับโอนระหว่างสาขาสำเร็จ ${savedDocNos.length} คัน (เลขที่ ${savedDocNos.join(", ")})`
      )
      setScreen("LIST")
      fetchVouchers(false)
    } catch {
      setFormError("เกิดข้อผิดพลาดในการบันทึกเอกสาร")
    } finally {
      setSaving(false)
    }
  }, [
    docDate, period, selectedVehicles, companyCode, branchCode, docCode, colorCode,
    fromWhs, toWhs, remarks1, remarks2, description, formMode, editingDocNo,
    fetchVouchers, fetchPendingGd2,
  ])

  const handleConfirmCancel = useCallback(async () => {
    if (!cancelTarget) return
    setCancelling(true)
    setCancelError("")
    try {
      const qs = new URLSearchParams({
        company_code: cancelTarget.company_code,
        branch_code: cancelTarget.branch_code,
      })
      const res = await fetch(
        `/api/v1/inv/icm260/${encodeURIComponent(cancelTarget.doc_code)}/${cancelTarget.doc_no}/cancel?${qs.toString()}`,
        { method: "POST" }
      )
      const d = await res.json()
      if (!res.ok) {
        setCancelError(d.detail || "ไม่สามารถยกเลิกเอกสารได้")
        return
      }
      setCancelTarget(null)
      setListSuccess(d.message || "ยกเลิกเอกสารเรียบร้อยแล้ว")
      if (screen === "FORM") setScreen("LIST")
      fetchVouchers(false)
    } catch {
      setCancelError("เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อยกเลิกเอกสาร")
    } finally {
      setCancelling(false)
    }
  }, [cancelTarget, screen, fetchVouchers])

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const totalPages = Math.max(1, Math.ceil(vouchers.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedVouchers = useMemo(
    () => vouchers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [vouchers, safePage]
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pendingModalOpen || whsModalOpen || cancelTarget || printOpen) {
        if (e.key === "F12") {
          e.preventDefault()
          setPendingModalOpen(false)
          setWhsModalOpen(false)
          setCancelTarget(null)
          setPrintOpen(false)
        }
        return
      }
      if (screen === "LIST") {
        if (e.key === "F1") {
          e.preventDefault()
          handleOpenCreate()
        } else if (e.key === "F5") {
          e.preventDefault()
          const sel = pagedVouchers[selectedRowIdx]
          if (sel) handleOpenDetail(sel, sel.is_editable ? "EDIT" : "VIEW")
          else fetchVouchers(false)
        } else if (e.key === "F8") {
          e.preventDefault()
          const sel = pagedVouchers[selectedRowIdx]
          if (sel) handleOpenDetail(sel, "VIEW", true)
        } else if (e.key === "F4") {
          e.preventDefault()
          const sel = pagedVouchers[selectedRowIdx]
          if (sel && sel.is_cancellable) {
            setCancelError("")
            setCancelTarget(sel)
          }
        } else if (e.key === "F3") {
          e.preventDefault()
          handleExitProgram()
        }
      } else {
        if (e.key === "F4" && !isReadOnly) {
          e.preventDefault()
          fetchPendingGd2(companyCode, toWhs)
          setPendingModalOpen(true)
        } else if (e.key === "F9" && !e.shiftKey && !isReadOnly && !saving) {
          e.preventDefault()
          handleSaveDocument()
        } else if (e.key === "F5" && isReadOnly && canEditCurrent) {
          e.preventDefault()
          setFormMode("EDIT")
        } else if (e.key === "F8" && formMode !== "CREATE") {
          e.preventDefault()
          setPrintOpen(true)
        } else if (
          (e.key === "F21" || (e.key === "F9" && e.shiftKey)) &&
          !isReadOnly &&
          formMode === "EDIT" &&
          canCancelCurrent &&
          currentRecordForCancel
        ) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget(currentRecordForCancel)
        } else if (e.key === "F12" || e.key === "F3") {
          e.preventDefault()
          setScreen("LIST")
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    pendingModalOpen, whsModalOpen, cancelTarget, printOpen, screen, pagedVouchers,
    selectedRowIdx, handleOpenCreate, handleOpenDetail, fetchVouchers, handleExitProgram,
    isReadOnly, saving, handleSaveDocument, formMode, canEditCurrent, canCancelCurrent, currentRecordForCancel,
  ])

  const selectedVoucher = pagedVouchers[selectedRowIdx] || null

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background rounded-lg border border-border shadow-xs text-xs">
      {screen === "LIST" ? (
        <>
          {/* หัวหน้าจอภาษาไทยล้วน ไม่มีปุ่มคำสั่งด้านบน */}
          <div className="px-4 py-2 border-b bg-card flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  ขั้นตอนการโอนรับสินค้า ระหว่างสาขา
                </h1>
                <p className="text-[11px] text-muted-foreground">
                  ทั้งหมด <span className="font-semibold text-foreground">{vouchers.length}</span> รายการ · ต้นทุนรวม{" "}
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(totalCostSum)}
                  </span>{" "}
                  บาท
                </p>
              </div>
            </div>
          </div>

          <div className="p-2.5 pb-2 shrink-0">
            <Icm260FilterBar
              companies={companies}
              branches={branchesForList}
              warehouses={warehouses}
              docCodes={docCodes}
              filterCompany={filterCompany}
              onFilterCompanyChange={(v) => {
                setFilterCompany(v)
                setFilterBranch("ALL")
              }}
              filterBranch={filterBranch}
              onFilterBranchChange={setFilterBranch}
              filterGlPeriod={filterGlPeriod}
              onFilterGlPeriodChange={setFilterGlPeriod}
              filterDocCode={filterDocCode}
              onFilterDocCodeChange={setFilterDocCode}
              filterFromWhs={filterFromWhs}
              onFilterFromWhsChange={setFilterFromWhs}
              filterToWhs={filterToWhs}
              onFilterToWhsChange={setFilterToWhs}
              dateFrom={dateFrom}
              onDateFromChange={setDateFrom}
              dateTo={dateTo}
              onDateToChange={setDateTo}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              actionModeFilter={actionModeFilter}
              onActionModeFilterChange={setActionModeFilter}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              onSearch={() => fetchVouchers(true)}
              onShowAllDates={() => {
                setDateFrom("")
                setDateTo("")
                setFilterGlPeriod("")
              }}
              onResetDefaults={() => {
                setFilterCompany("99")
                setFilterBranch("ALL")
                setFilterGlPeriod("")
                setFilterDocCode("ALL")
                setFilterFromWhs("ALL")
                setFilterToWhs("ALL")
                setDateFrom(getCurrentMonthStartDmy())
                setDateTo(getTodayDmy())
                setStatusFilter("ALL")
                setActionModeFilter("ALL")
                setSearchQuery("")
              }}
              listError={listError}
              listSuccess={listSuccess}
              onDismissSuccess={() => setListSuccess("")}
            />
          </div>

          {/* ตารางรายการ (Scroll เฉพาะภายในตาราง) */}
          <div className="flex-1 min-h-0 overflow-auto border-t border-border bg-card shadow-inner">
            <Table className="w-full text-xs">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs border-b border-border">
                <TableRow className="text-[11px]">
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="w-36 font-bold">ประเภทเอกสาร</TableHead>
                  <TableHead className="w-24 font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 font-bold">วันที่เอกสาร</TableHead>
                  <TableHead className="min-w-[200px] font-bold">เลขคัสซี / รุ่นสินค้า</TableHead>
                  <TableHead className="w-32 font-bold">คลังต้นทาง</TableHead>
                  <TableHead className="w-32 font-bold">คลังปลายทาง</TableHead>
                  <TableHead className="w-28 font-bold">ใบโอนอ้างอิง</TableHead>
                  <TableHead className="w-28 text-right font-bold">ต้นทุนรวม</TableHead>
                  <TableHead className="w-36 text-center font-bold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingList ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-32 text-center text-muted-foreground">
                      กำลังโหลดรายการโอนรับสินค้าระหว่างสาขา...
                    </TableCell>
                  </TableRow>
                ) : pagedVouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-32 text-center text-muted-foreground">
                      ไม่พบรายการเอกสารโอนรับสินค้าระหว่างสาขาตามเงื่อนไขที่ระบุ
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
                        onDoubleClick={() => handleOpenDetail(rec, rec.is_editable ? "EDIT" : "VIEW")}
                        className={cn(
                          "cursor-pointer transition-colors",
                          isSelected
                            ? "bg-blue-50/90 dark:bg-blue-950/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-900/40",
                          isCancelled && "opacity-60"
                        )}
                      >
                        <TableCell className="text-center font-mono text-muted-foreground">{rowNo}</TableCell>
                        <TableCell className="text-center">
                          {isCancelled ? (
                            <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400">
                              ปกติ
                            </span>
                          )}
                        </TableCell>
                        <TableCell>{rec.doc_code === "221" ? "โอนรับระหว่างคลัง" : `เอกสาร ${rec.doc_code}`}</TableCell>
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatDocNo(rec.doc_no)}
                        </TableCell>
                        <TableCell className="font-mono">{rec.doc_date_formatted}</TableCell>
                        <TableCell>
                          <div className="font-mono font-semibold">{rec.frame_no}</div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[220px]">
                            {rec.item_name || rec.item_code || "-"}
                            {rec.line_count > 1 ? ` (${rec.line_count} รายการ)` : ""}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono font-semibold mr-1">{rec.from_whs}</span>
                          <span className="text-muted-foreground">{rec.from_whs_name}</span>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono font-semibold mr-1">{rec.to_whs}</span>
                          <span className="text-muted-foreground">{rec.to_whs_name}</span>
                        </TableCell>
                        <TableCell className="font-mono text-muted-foreground">
                          {rec.ref_doc_no ? formatDocNo(rec.ref_doc_no) : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(rec.total_amount)}
                        </TableCell>
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenDetail(rec, rec.is_editable ? "EDIT" : "VIEW")}
                              className={cn(
                                "h-6 px-2 text-[11px] gap-1",
                                rec.is_editable
                                  ? "border-blue-300 text-blue-700 hover:bg-blue-50"
                                  : "border-slate-300 text-slate-600 hover:bg-slate-50"
                              )}
                            >
                              {rec.is_editable ? (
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
                              variant="outline"
                              size="sm"
                              title="พิมพ์ใบรับโอนรถยนต์"
                              onClick={() => handleOpenDetail(rec, "VIEW", true)}
                              className="h-6 w-6 p-0 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                            >
                              <Printer className="w-3 h-3" />
                            </Button>
                            {rec.is_cancellable && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                title="ยกเลิกเอกสาร"
                                onClick={() => {
                                  setCancelError("")
                                  setCancelTarget(rec)
                                }}
                                className="h-6 w-6 p-0 border-rose-300 text-rose-700 hover:bg-rose-50"
                              >
                                <XCircle className="w-3 h-3" />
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
              ทั้งหมด <span className="font-semibold text-foreground">{vouchers.length}</span> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว) · ต้นทุนรวม{" "}
              <span className="font-mono font-bold text-foreground">{formatCurrency(totalCostSum)}</span> บาท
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
                className="h-6 w-6 p-0"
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
                className="h-6 w-6 p-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวของหน้าจอที่ 1 */}
          <div className="px-3 py-1.5 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                size="sm"
                onClick={handleOpenCreate}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มเอกสาร (F1)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedVoucher}
                onClick={() => selectedVoucher && handleOpenDetail(selectedVoucher, selectedVoucher.is_editable ? "EDIT" : "VIEW")}
                className="h-7 px-2.5 text-xs gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
              >
                <Edit3 className="w-3.5 h-3.5" />
                แก้ไข (F5)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedVoucher}
                onClick={() => selectedVoucher && handleOpenDetail(selectedVoucher, "VIEW", true)}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-600" />
                ดูรายละเอียด / พิมพ์ (F8)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedVoucher || !selectedVoucher.is_cancellable}
                onClick={() => {
                  if (!selectedVoucher) return
                  setCancelError("")
                  setCancelTarget(selectedVoucher)
                }}
                className="h-7 px-2.5 text-xs text-rose-700 border-rose-300 hover:bg-rose-50 gap-1"
              >
                <XCircle className="w-3.5 h-3.5" />
                ยกเลิกเอกสาร (F4)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchVouchers(false)}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                รีเฟรช
              </Button>
              <span className="text-[11px] text-muted-foreground hidden xl:inline shrink-0 ml-1">
                (ดับเบิลคลิกแถวเพื่อดูหรือแก้ไขเอกสาร)
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExitProgram}
              className="h-7 px-3 text-xs gap-1.5 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </>
      ) : (
        <>
          {/* หัวหน้าจอที่ 2 */}
          <div className="px-4 py-2 border-b bg-card flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center">
                <Truck className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {formMode === "CREATE"
                    ? "บันทึกโอนรับสินค้าระหว่างสาขา"
                    : formMode === "EDIT"
                    ? `แก้ไขใบโอนรับสินค้าระหว่างสาขา เลขที่ ${formatDocNo(editingDocNo)}`
                    : `แสดงรายละเอียดใบโอนรับสินค้าระหว่างสาขา เลขที่ ${formatDocNo(editingDocNo)}`}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {formMode === "VIEW"
                    ? "โหมดดูข้อมูลอย่างเดียว"
                    : "เลือกรายการรถยนต์ค้างรับจากคลังระหว่างทางเพื่อรับเข้าคลังสาขาปลายทาง"}
                </div>
              </div>
            </div>
            <Badge variant={formMode === "VIEW" ? "secondary" : "default"} className="text-xs">
              {formMode === "CREATE" ? "สร้างเอกสารใหม่" : formMode === "EDIT" ? "กำลังแก้ไขข้อมูล" : "ดูข้อมูลอย่างเดียว"}
            </Badge>
          </div>

          <div className="flex-1 min-h-0 flex flex-col gap-2.5 p-2.5 overflow-hidden">
            <Icm260HeaderCard
              mode={formMode}
              isReadOnly={isReadOnly}
              companies={companies}
              branches={branchesForForm}
              warehouses={warehouses}
              docCodes={docCodes}
              companyCode={companyCode}
              onCompanyChange={(v) => {
                setCompanyCode(v)
                const firstBrn = allBranches.find((b) => b.company_code === v)?.code || "00"
                setBranchCode(firstBrn)
                const tw = branchToWhs(firstBrn)
                setToWhs(tw)
                setSelectedVehicles([])
                syncHeaderFromSelection([])
                fetchNextDocPreview(v, firstBrn, docCode, docDate)
                fetchPendingGd2(v, tw)
              }}
              branchCode={branchCode}
              onBranchChange={(v) => {
                setBranchCode(v)
                const tw = branchToWhs(v)
                setToWhs(tw)
                setSelectedVehicles([])
                syncHeaderFromSelection([])
                fetchNextDocPreview(companyCode, v, docCode, docDate)
                fetchPendingGd2(companyCode, tw)
              }}
              docCode={docCode}
              onDocCodeChange={(v) => {
                setDocCode(v)
                fetchNextDocPreview(companyCode, branchCode, v, docDate)
              }}
              period={period}
              onPeriodChange={(v) => {
                clearFieldError("period")
                setPeriod(v)
              }}
              docNoDisplay={docNoDisplay}
              docDate={docDate}
              onDocDateChange={(v) => {
                clearFieldError("docDate")
                setDocDate(v)
                setPeriod(deriveGlPeriodFromDmy(v))
                if (formMode === "CREATE") fetchNextDocPreview(companyCode, branchCode, docCode, v)
              }}
              fromWhsDisplay={
                fromWhs
                  ? (() => {
                      const fn = warehouses.find((w) => w.code === fromWhs)?.name
                      return fn && fn !== fromWhs ? `${fromWhs} — ${fn}` : fromWhs
                    })()
                  : "GD2 — คลังพักสินค้าระหว่างโอนสาขา"
              }
              toWhs={toWhs}
              onToWhsChange={(v) => {
                clearFieldError("toWhs")
                setToWhs(v)
                setSelectedVehicles([])
                syncHeaderFromSelection([])
                fetchPendingGd2(companyCode, v)
              }}
              refDocNoDisplay={
                selectedVehicles.length > 1
                  ? `หลายใบโอน (${selectedVehicles.length} คัน)`
                  : refDocNo
                    ? formatDocNo(refDocNo)
                    : ""
              }
              refDocDate={refDocDate}
              freightAmount={freightAmount}
              remarks1={remarks1}
              onRemarks1Change={setRemarks1}
              remarks2={remarks2}
              onRemarks2Change={setRemarks2}
              description={description}
              onDescriptionChange={setDescription}
              lockReason={lockReason}
              formError={formError}
              errorFields={errorFields}
            />

            <Icm260DetailTabs
              mode={formMode}
              isReadOnly={isReadOnly}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              vehicles={displayPendingVehicles}
              loadingPending={loadingPending}
              selectedVehicles={selectedVehicles}
              glEntries={glEntries}
              toWhs={toWhs}
              onToggleVehicle={handleToggleVehicle}
              onToggleAllVisible={handleToggleAllVisible}
              onOpenPendingModal={() => {
                fetchPendingGd2(companyCode, toWhs)
                setPendingModalOpen(true)
              }}
              hasItemsError={Boolean(errorFields.items)}
            />

            {/* แถบสรุปยอดท้ายตาราง (สไตล์เดียวกับหน้า รับจากบริษัทขนส่ง) */}
            <div className="rounded-md border bg-card px-4 py-2 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs shrink-0">
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span>
                  คลังต้นทาง:{" "}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {fromWhs
                      ? (() => {
                          const fn = warehouses.find((w) => w.code === fromWhs)?.name
                          return fn && fn !== fromWhs ? `${fromWhs} — ${fn}` : fromWhs
                        })()
                      : "GD2 — คลังพักระหว่างโอนสาขา"}
                  </strong>
                </span>
                <span className="text-muted-foreground">→</span>
                <span>
                  คลังปลายทาง:{" "}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {toWhs
                      ? (() => {
                          const tn = warehouses.find((w) => w.code === toWhs)?.name
                          return tn && tn !== toWhs ? `${toWhs} — ${tn}` : toWhs
                        })()
                      : "-"}
                  </strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <span className="text-muted-foreground mr-1">จำนวนรถ:</span>
                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                    {selectedTotals.count.toLocaleString("en-US")} คัน
                  </span>
                </div>
                {selectedTotals.freight > 0 && (
                  <div>
                    <span className="text-muted-foreground mr-1">ค่าขนส่ง:</span>
                    <span className="font-mono font-bold text-foreground">
                      {formatCurrency(selectedTotals.freight)} บาท
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-muted-foreground mr-1">มูลค่าทุนรวม:</span>
                  <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(selectedTotals.cost)} บาท
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวของหน้าจอที่ 2 */}
          <div className="px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <div className="flex items-center gap-2 shrink-0">
              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSaveDocument}
                  className="h-7 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {saving ? "กำลังบันทึก..." : formMode === "EDIT" ? "บันทึกการแก้ไข (F9)" : "บันทึกเอกสาร (F9)"}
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
                  แก้ไขเอกสาร (F5)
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
                  พิมพ์ใบรับโอนรถยนต์ (F8)
                </Button>
              )}

              {!isReadOnly && formMode === "EDIT" && canCancelCurrent && currentRecordForCancel && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelError("")
                    setCancelTarget(currentRecordForCancel)
                  }}
                  className="h-7 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 gap-1.5 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  ยกเลิกเอกสาร (F21)
                </Button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setScreen("LIST")}
              className="h-7 px-3 text-xs gap-1.5 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              กลับหน้ารายการ (F12)
            </Button>
          </div>
        </>
      )}

      <Icm260PendingChassisModal
        open={pendingModalOpen}
        onClose={() => setPendingModalOpen(false)}
        vehicles={pendingVehicles}
        loading={loadingPending}
        onSelect={applyPendingVehicle}
      />

      <Icm260WhsLookupModal
        open={whsModalOpen}
        onClose={() => setWhsModalOpen(false)}
        warehouses={warehouses}
        onSelect={(w) => {
          clearFieldError("fromWhs")
          setFromWhs(w.code)
        }}
      />

      <Icm260CancelDialog
        target={cancelTarget}
        cancelling={cancelling}
        errorMsg={cancelError}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <Icm260PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        docCode={docCode}
        docNo={String(editingDocNo || "")}
        companyCode={companyCode}
        companyName={companies.find((c) => c.code === companyCode)?.name || ""}
        branchCode={branchCode}
        branchName={branchesForForm.find((b) => b.code === branchCode)?.name || ""}
        docDateFormatted={docDate}
        docDateThai={docDateThai}
        fromWhs={fromWhs}
        fromWhsName={warehouses.find((w) => w.code === fromWhs)?.name || fromWhs}
        toWhs={toWhs}
        toWhsName={warehouses.find((w) => w.code === toWhs)?.name || toWhs}
        refDocNo={refDocNo}
        refDocDateFormatted={refDocDate}
        freightAmount={freightAmount}
        remarks1={remarks1}
        remarks2={remarks2}
        description={description}
        items={items}
        glEntries={glEntries}
        isPrinted={isPrinted}
        onMarkedPrinted={() => setIsPrinted(true)}
      />
    </div>
  )
}
