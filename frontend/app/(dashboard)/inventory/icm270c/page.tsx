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
  CompanyOption,
  Icm270DocumentDetail,
  Icm270DocumentSummary,
  PAGE_SIZE,
  PendingVehicleItem,
  WarehouseOption,
  deriveGlPeriodFromDmy,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Icm270FilterBar } from "./Icm270FilterBar"
import { Icm270HeaderCard } from "./Icm270HeaderCard"
import { Icm270DetailTable } from "./Icm270DetailTable"
import { Icm270CancelDialog, Icm270PendingVehicleModal } from "./Icm270Modals"
import { Icm270PrintModal } from "./Icm270PrintModal"

export default function Icm270CarrierReceiptPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")

  // ข้อมูลรหัสพื้นฐาน
  const [companies, setCompanies] = useState<CompanyOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [allBranches, setAllBranches] = useState<BranchOption[]>([
    { company_code: "99", code: "00", name: "สำนักงานใหญ่", default_warehouse: "W00" },
  ])
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([
    { code: "GD1", name: "บจก.ยานสยามขนส่ง" },
    { code: "W00", name: "ระยอง" },
  ])
  const [lockDateFormatted, setLockDateFormatted] = useState("")

  // ตัวกรองหน้ารายการ
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("ALL")
  const [filterToWarehouse, setFilterToWarehouse] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState(() => getTodayDmy())
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [actionFilter, setActionFilter] = useState<"ALL" | "CAN_EDIT" | "VIEW_ONLY">("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [documents, setDocuments] = useState<Icm270DocumentSummary[]>([])
  const [totalQtySum, setTotalQtySum] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState("")
  const [listSuccess, setListSuccess] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIdx, setSelectedRowIdx] = useState(0)

  // สถานะฟอร์ม
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [glPeriod, setGlPeriod] = useState(() => deriveGlPeriodFromDmy(getTodayDmy()))
  const [docNoDisplay, setDocNoDisplay] = useState("")
  const [docDate, setDocDate] = useState(() => getTodayDmy())
  const [toWarehouse, setToWarehouse] = useState("W00")
  const [refDocNo, setRefDocNo] = useState("")
  const [refDocDate, setRefDocDate] = useState(() => getTodayDmy())
  const [equipment1, setEquipment1] = useState("สมุดรับประกันและเครื่องมือ")
  const [equipment2, setEquipment2] = useState("ครบชุด")
  const [description, setDescription] = useState("รับรถจากขนส่งลงคลัง W00")

  const [pendingVehicles, setPendingVehicles] = useState<PendingVehicleItem[]>([])
  const [loadingPending, setLoadingPending] = useState(false)
  const [selectedChassisSet, setSelectedChassisSet] = useState<Set<string>>(new Set())
  const [pendingSearch, setPendingSearch] = useState("")
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false)

  const [activeDetail, setActiveDetail] = useState<Icm270DocumentDetail | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  const [cancelTarget, setCancelTarget] = useState<Icm270DocumentSummary | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState("")

  const [printOpen, setPrintOpen] = useState(false)
  const [printFormType, setPrintFormType] = useState<"TRANSFER" | "RUSTPROOF">("TRANSFER")

  const branchesForList = useMemo(
    () =>
      filterCompany === "ALL"
        ? allBranches
        : allBranches.filter((b) => b.company_code === filterCompany),
    [allBranches, filterCompany]
  )

  const branchesForForm = useMemo(
    () => allBranches.filter((b) => b.company_code === companyCode),
    [allBranches, companyCode]
  )

  const clearFieldError = useCallback((key: string) => {
    setFormError("")
    setErrorFields((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }, [])

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const res = await fetch("/api/v1/inv/icm270/lookups/options")
        if (!res.ok) return
        const data = await res.json()
        if (Array.isArray(data.companies) && data.companies.length > 0) setCompanies(data.companies)
        if (Array.isArray(data.branches) && data.branches.length > 0) setAllBranches(data.branches)
        if (Array.isArray(data.warehouses) && data.warehouses.length > 0) setWarehouses(data.warehouses)
        if (data.lock_date_formatted) setLockDateFormatted(data.lock_date_formatted)
      } catch {
        // คงค่าเริ่มต้นที่ตั้งไว้
      }
    }
    loadOptions()
  }, [])

  const fetchDocuments = useCallback(
    async (resetPage = false) => {
      setLoadingList(true)
      setListError("")
      try {
        const qs = new URLSearchParams({
          company_code: filterCompany || "99",
          branch_code: filterBranch || "ALL",
          to_warehouse: filterToWarehouse || "ALL",
          status: statusFilter || "ALL",
          action_filter: actionFilter || "ALL",
          limit: "500",
        })
        if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
        if (dateTo.trim()) qs.set("date_to", dateTo.trim())
        if (searchQuery.trim()) qs.set("search", searchQuery.trim())

        const res = await fetch(`/api/v1/inv/icm270?${qs.toString()}`)
        const data = await res.json()
        if (!res.ok) {
          setListError(data?.detail || "ไม่สามารถโหลดรายการรับรถจากขนส่งได้")
          setDocuments([])
          return
        }
        setDocuments(Array.isArray(data.items) ? data.items : [])
        setTotalQtySum(Number(data.total_qty || 0))
        setTotalAmountSum(Number(data.total_amount || 0))
        if (resetPage) setPage(1)
      } catch {
        setListError("เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อโหลดข้อมูล")
      } finally {
        setLoadingList(false)
      }
    },
    [filterCompany, filterBranch, filterToWarehouse, dateFrom, dateTo, statusFilter, actionFilter, searchQuery]
  )

  useEffect(() => {
    const t = setTimeout(() => {
      fetchDocuments(true)
    }, 180)
    return () => clearTimeout(t)
  }, [fetchDocuments])

  const loadCreateContext = useCallback(async (cmp: string, brn: string, prd: string, dte: string) => {
    setLoadingPending(true)
    try {
      const qsPending = new URLSearchParams({ company_code: cmp, branch_code: brn })
      const qsNext = new URLSearchParams({ company_code: cmp, branch_code: brn, gl_period: prd, doc_date: dte })
      const [resP, resN] = await Promise.all([
        fetch(`/api/v1/inv/icm270/pending-gd1?${qsPending.toString()}`),
        fetch(`/api/v1/inv/icm270/next-doc-no?${qsNext.toString()}`),
      ])
      if (resP.ok) {
        const dp = await resP.json()
        setPendingVehicles(Array.isArray(dp.items) ? dp.items : [])
      }
      if (resN.ok) {
        const dn = await resN.json()
        if (dn.next_doc_no_formatted) setDocNoDisplay(dn.next_doc_no_formatted)
      }
    } catch {
      // คงรายการเดิม
    } finally {
      setLoadingPending(false)
    }
  }, [])

  const handleOpenCreate = useCallback(() => {
    const today = getTodayDmy()
    const prd = deriveGlPeriodFromDmy(today)
    const initCmp = filterCompany !== "ALL" ? filterCompany : "99"
    const initBrn = filterBranch !== "ALL" ? filterBranch : "00"
    const brnObj = allBranches.find((b) => b.company_code === initCmp && b.code === initBrn)
    const initWhs = brnObj?.default_warehouse || `W${initBrn}`

    setFormMode("CREATE")
    setActiveDetail(null)
    setCompanyCode(initCmp)
    setBranchCode(initBrn)
    setGlPeriod(prd)
    setDocDate(today)
    setToWarehouse(initWhs)
    setRefDocNo("")
    setRefDocDate(today)
    setEquipment1("สมุดรับประกันและเครื่องมือ")
    setEquipment2("ครบชุด")
    setDescription(`รับรถจากขนส่งลงคลัง ${initWhs}`)
    setSelectedChassisSet(new Set())
    setPendingSearch("")
    setFormError("")
    setErrorFields({})
    setScreen("FORM")
    loadCreateContext(initCmp, initBrn, prd, today)
  }, [filterCompany, filterBranch, allBranches, loadCreateContext])

  const handleOpenDetail = useCallback(
    async (row: Icm270DocumentSummary, targetMode: "EDIT" | "VIEW", openPrint = false) => {
      setListError("")
      try {
        const qs = new URLSearchParams({
          company_code: row.company_code,
          branch_code: row.branch_code,
        })
        const res = await fetch(`/api/v1/inv/icm270/${encodeURIComponent(row.doc_code)}/${row.doc_no}?${qs.toString()}`)
        const data: Icm270DocumentDetail = await res.json()
        if (!res.ok) {
          setListError((data as unknown as { detail?: string })?.detail || "ไม่สามารถเปิดรายละเอียดเอกสารได้")
          return
        }
        setActiveDetail(data)
        setCompanyCode(data.company_code)
        setBranchCode(data.branch_code)
        setGlPeriod(data.gl_period)
        setDocNoDisplay(data.doc_no_formatted)
        setDocDate(data.doc_date_formatted)
        setToWarehouse(data.to_warehouse)
        setRefDocNo(data.ref_doc_no)
        setRefDocDate(data.ref_doc_date_formatted)
        setEquipment1(data.equipment_1)
        setEquipment2(data.equipment_2)
        setDescription(data.description)
        setFormError("")
        setErrorFields({})
        setFormMode(targetMode === "EDIT" && data.can_edit ? "EDIT" : "VIEW")
        setScreen("FORM")
        if (openPrint) {
          setPrintFormType("TRANSFER")
          setPrintOpen(true)
        }
      } catch {
        setListError("เกิดข้อผิดพลาดในการโหลดรายละเอียดเอกสาร")
      }
    },
    []
  )

  const selectedVehicles = useMemo(
    () => pendingVehicles.filter((v) => selectedChassisSet.has(v.chassis_no)),
    [pendingVehicles, selectedChassisSet]
  )

  const handleToggleChassis = useCallback((chassisNo: string) => {
    clearFieldError("items")
    setSelectedChassisSet((prev) => {
      const next = new Set(prev)
      if (next.has(chassisNo)) next.delete(chassisNo)
      else next.add(chassisNo)
      return next
    })
  }, [clearFieldError])

  const handleSaveDocument = useCallback(async () => {
    const nextErrs: Record<string, boolean> = {}
    if (!docDate.trim()) nextErrs.docDate = true
    if (!glPeriod.trim()) nextErrs.glPeriod = true
    if (!description.trim()) nextErrs.description = true
    if (formMode === "CREATE" && selectedVehicles.length === 0) nextErrs.items = true

    if (Object.keys(nextErrs).length > 0) {
      setErrorFields(nextErrs)
      if (nextErrs.items) {
        setFormError("กรุณาเลือกรายการรถยนต์ค้างรับจากคลังขนส่งอย่างน้อย 1 คัน")
      } else {
        setFormError("กรุณากรอกข้อมูลที่มีเครื่องหมาย * ให้ครบถ้วน")
      }
      return
    }

    setSaving(true)
    setFormError("")
    setErrorFields({})
    try {
      if (formMode === "CREATE") {
        const res = await fetch("/api/v1/inv/icm270", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            company_code: companyCode,
            branch_code: branchCode,
            gl_period: glPeriod.trim(),
            doc_date: docDate.trim(),
            to_warehouse: toWarehouse,
            ref_doc_no: refDocNo.trim(),
            ref_doc_date: refDocDate.trim(),
            equipment_1: equipment1.trim(),
            equipment_2: equipment2.trim(),
            description: description.trim(),
            user_id: "ADMIN",
            items: selectedVehicles.map((v) => ({
              item_code: v.item_code,
              color_code: v.color_code,
              chassis_no: v.chassis_no,
            })),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          setFormError(data?.detail || "ไม่สามารถบันทึกเอกสารได้")
          return
        }
        setListSuccess(data.message || `บันทึกเอกสารเลขที่ ${data.doc_no_formatted} เรียบร้อยแล้ว`)
        await fetchDocuments(false)
        const qs = new URLSearchParams({ company_code: companyCode, branch_code: branchCode })
        const dRes = await fetch(`/api/v1/inv/icm270/221/${data.doc_no}?${qs.toString()}`)
        if (dRes.ok) {
          const detail: Icm270DocumentDetail = await dRes.json()
          setActiveDetail(detail)
          setDocNoDisplay(detail.doc_no_formatted)
          setFormMode("VIEW")
          setPrintFormType("TRANSFER")
          setPrintOpen(true)
        } else {
          setScreen("LIST")
        }
      } else if (formMode === "EDIT" && activeDetail) {
        const qs = new URLSearchParams({ company_code: activeDetail.company_code, branch_code: activeDetail.branch_code })
        const res = await fetch(`/api/v1/inv/icm270/${encodeURIComponent(activeDetail.doc_code)}/${activeDetail.doc_no}?${qs.toString()}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ref_doc_no: refDocNo.trim(),
            ref_doc_date: refDocDate.trim(),
            equipment_1: equipment1.trim(),
            equipment_2: equipment2.trim(),
            description: description.trim(),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          setFormError(data?.detail || "ไม่สามารถบันทึกการแก้ไขได้")
          return
        }
        setListSuccess(data.message || "บันทึกการแก้ไขเรียบร้อยแล้ว")
        await fetchDocuments(false)
        const dRes = await fetch(`/api/v1/inv/icm270/${encodeURIComponent(activeDetail.doc_code)}/${activeDetail.doc_no}?${qs.toString()}`)
        if (dRes.ok) {
          const detail: Icm270DocumentDetail = await dRes.json()
          setActiveDetail(detail)
        }
        setFormMode("VIEW")
      }
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }, [
    docDate, glPeriod, description, formMode, selectedVehicles, companyCode, branchCode,
    toWarehouse, refDocNo, refDocDate, equipment1, equipment2, activeDetail, fetchDocuments,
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
        `/api/v1/inv/icm270/${encodeURIComponent(cancelTarget.doc_code)}/${cancelTarget.doc_no}/cancel?${qs.toString()}`,
        { method: "POST" }
      )
      const data = await res.json()
      if (!res.ok) {
        setCancelError(data?.detail || "ไม่สามารถยกเลิกเอกสารได้")
        return
      }
      setListSuccess(data.message || `ยกเลิกเอกสารเลขที่ ${cancelTarget.doc_no_formatted} เรียบร้อยแล้ว`)
      setCancelTarget(null)
      setScreen("LIST")
      await fetchDocuments(false)
    } catch {
      setCancelError("เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อยกเลิกเอกสาร")
    } finally {
      setCancelling(false)
    }
  }, [cancelTarget, fetchDocuments])

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const totalPages = Math.max(1, Math.ceil(documents.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedDocs = useMemo(
    () => documents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [documents, safePage]
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (vehicleModalOpen || cancelTarget || printOpen) {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setVehicleModalOpen(false)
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
          const targetRow = pagedDocs[selectedRowIdx]
          if (targetRow) {
            handleOpenDetail(targetRow, targetRow.status !== "I" && targetRow.can_edit ? "EDIT" : "VIEW")
          }
        } else if (e.key === "F3") {
          e.preventDefault()
          handleExitProgram()
        }
      } else {
        if (e.key === "F1" && formMode !== "VIEW" && !saving) {
          e.preventDefault()
          handleSaveDocument()
        } else if (e.key === "F4" && formMode === "CREATE") {
          e.preventDefault()
          setVehicleModalOpen(true)
        } else if ((e.key === "F21" || (e.key === "F9" && e.shiftKey)) && activeDetail && activeDetail.can_cancel) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget({
            status: activeDetail.status,
            company_code: activeDetail.company_code,
            branch_code: activeDetail.branch_code,
            doc_code: activeDetail.doc_code,
            doc_no: activeDetail.doc_no,
            doc_no_formatted: activeDetail.doc_no_formatted,
            doc_date: activeDetail.doc_date,
            doc_date_formatted: activeDetail.doc_date_formatted,
            from_warehouse: activeDetail.from_warehouse,
            from_warehouse_name: activeDetail.from_warehouse_name,
            to_warehouse: activeDetail.to_warehouse,
            to_warehouse_name: activeDetail.to_warehouse_name,
            chassis_no: activeDetail.items[0]?.chassis_no || "",
            engine_no: activeDetail.items[0]?.engine_no || "",
            item_code: activeDetail.items[0]?.item_code || "",
            item_name: activeDetail.items[0]?.item_name || "",
            color_code: activeDetail.items[0]?.color_code || "",
            color_name: activeDetail.items[0]?.color_name || "",
            ref_doc_no: activeDetail.ref_doc_no,
            ref_doc_date: activeDetail.ref_doc_date,
            ref_doc_date_formatted: activeDetail.ref_doc_date_formatted,
            equipment_1: activeDetail.equipment_1,
            equipment_2: activeDetail.equipment_2,
            description: activeDetail.description,
            printed: activeDetail.printed,
            total_qty: activeDetail.total_qty,
            total_amount: activeDetail.total_amount,
            line_count: activeDetail.items.length,
            supports_rustproof: activeDetail.supports_rustproof,
            can_edit: activeDetail.can_edit,
            can_cancel: activeDetail.can_cancel,
            guard_reason: activeDetail.guard_reason,
          })
        } else if (e.key === "F12" || e.key === "F3") {
          e.preventDefault()
          setScreen("LIST")
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    vehicleModalOpen, cancelTarget, printOpen, screen, formMode, saving, activeDetail,
    pagedDocs, selectedRowIdx, handleOpenCreate, handleOpenDetail, handleExitProgram, handleSaveDocument,
  ])

  const selectedFormTotalCost = useMemo(() => {
    if (formMode === "CREATE") {
      return selectedVehicles.reduce((acc, v) => acc + v.unit_cost, 0)
    }
    return activeDetail?.total_amount || 0
  }, [formMode, selectedVehicles, activeDetail])

  const selectedFormTotalQty = useMemo(() => {
    if (formMode === "CREATE") {
      return selectedVehicles.reduce((acc, v) => acc + v.qty, 0)
    }
    return activeDetail?.total_qty || 0
  }, [formMode, selectedVehicles, activeDetail])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden rounded-lg border border-border shadow-xs">
      {screen === "LIST" ? (
        <>
          {/* ส่วนหัวหน้าจอภาษาไทยล้วน ไม่มีปุ่มคำสั่งด้านบน */}
          <div className="shrink-0 px-4 py-2.5 border-b bg-card flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4 text-rose-600" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  รับรถจากขนส่ง ลงโกดังบริษัท
                </h1>
                <p className="text-xs text-muted-foreground">
                  ทั้งหมด <span className="font-semibold text-foreground">{documents.length}</span> รายการ · จำนวนรวม{" "}
                  <span className="font-mono font-semibold text-foreground">{totalQtySum.toLocaleString("th-TH")}</span> คัน · มูลค่าทุนรวม{" "}
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(totalAmountSum)}
                  </span>{" "}
                  บาท
                  {lockDateFormatted && (
                    <span className="ml-2 text-[11px]">· ปิดงวดคลังถึงวันที่ {lockDateFormatted}</span>
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="p-2.5 pb-1.5 shrink-0">
            <Icm270FilterBar
              companies={companies}
              branches={branchesForList}
              warehouses={warehouses}
              filterCompany={filterCompany}
              onFilterCompanyChange={(v) => {
                setFilterCompany(v)
                setFilterBranch("ALL")
              }}
              filterBranch={filterBranch}
              onFilterBranchChange={setFilterBranch}
              filterToWarehouse={filterToWarehouse}
              onFilterToWarehouseChange={setFilterToWarehouse}
              dateFrom={dateFrom}
              onDateFromChange={setDateFrom}
              dateTo={dateTo}
              onDateToChange={setDateTo}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              actionFilter={actionFilter}
              onActionFilterChange={setActionFilter}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              onShowAllDates={() => {
                setDateFrom("")
                setDateTo("")
              }}
              onResetDefaults={() => {
                setFilterCompany("99")
                setFilterBranch("ALL")
                setFilterToWarehouse("ALL")
                setDateFrom(getCurrentMonthStartDmy())
                setDateTo(getTodayDmy())
                setStatusFilter("ALL")
                setActionFilter("ALL")
                setSearchQuery("")
              }}
              listError={listError}
              listSuccess={listSuccess}
              onDismissSuccess={() => setListSuccess("")}
            />
          </div>

          {/* ตารางรายการเอกสาร (Scroll ภายในพื้นที่ตารางเท่านั้น) */}
          <div className="flex-1 min-h-0 overflow-auto mx-2.5 rounded-md border bg-card shadow-inner">
            <Table className="text-xs">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs">
                <TableRow>
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="w-24 font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 font-bold">วันที่รับเข้า</TableHead>
                  <TableHead className="min-w-[170px] font-bold">คลังต้นทาง → ปลายทาง</TableHead>
                  <TableHead className="w-44 font-bold">เลขคัสซี / เลขเครื่อง</TableHead>
                  <TableHead className="min-w-[140px] font-bold">รุ่นรถ / สี</TableHead>
                  <TableHead className="w-20 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-28 text-right font-bold">มูลค่าทุน (บาท)</TableHead>
                  <TableHead className="w-28 font-bold">เลขที่อ้างอิง</TableHead>
                  <TableHead className="w-36 text-center font-bold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingList ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-32 text-center text-muted-foreground">
                      กำลังโหลดรายการเอกสารรับรถจากขนส่ง...
                    </TableCell>
                  </TableRow>
                ) : pagedDocs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-36 text-center text-muted-foreground">
                      ไม่พบรายการเอกสารรับรถจากขนส่งในช่วงวันที่และเงื่อนไขที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedDocs.map((row, idx) => {
                    const rowNo = (safePage - 1) * PAGE_SIZE + idx + 1
                    const isSelected = idx === selectedRowIdx
                    const isCancelled = row.status === "I"
                    return (
                      <TableRow
                        key={`${row.company_code}-${row.branch_code}-${row.doc_code}-${row.doc_no}`}
                        onClick={() => setSelectedRowIdx(idx)}
                        onDoubleClick={() => handleOpenDetail(row, !isCancelled && row.can_edit ? "EDIT" : "VIEW")}
                        title="ดับเบิลคลิกเพื่อดูหรือแก้ไขเอกสาร"
                        className={cn(
                          "cursor-pointer transition-colors",
                          isSelected ? "bg-blue-50/90 dark:bg-blue-950/40" : "hover:bg-slate-50 dark:hover:bg-slate-900/40",
                          isCancelled && "opacity-60"
                        )}
                      >
                        <TableCell className="text-center font-mono text-muted-foreground">{rowNo}</TableCell>
                        <TableCell className="text-center">
                          {isCancelled ? (
                            <Badge className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px] hover:bg-rose-50">
                              ยกเลิก
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px] hover:bg-emerald-50">
                              ปกติ
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatDocNo(row.doc_no)}
                        </TableCell>
                        <TableCell className="font-mono">{row.doc_date_formatted}</TableCell>
                        <TableCell>
                          <span className="text-muted-foreground">{row.from_warehouse_name}</span>
                          <span className="mx-1 text-slate-400">→</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {row.to_warehouse_name}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="font-mono font-semibold">{row.chassis_no}</div>
                          {row.engine_no && (
                            <div className="text-[11px] font-mono text-muted-foreground">เครื่อง: {row.engine_no}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold">{row.item_name}</div>
                          <div className="text-[11px] text-muted-foreground">
                            สี {row.color_name || row.color_code || "-"}
                            {row.line_count > 1 ? ` · รวม ${row.line_count} คัน` : ""}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono">{row.total_qty.toLocaleString("th-TH")}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.total_amount)}
                        </TableCell>
                        <TableCell className="font-mono text-muted-foreground">{row.ref_doc_no || "-"}</TableCell>
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenDetail(row, !isCancelled && row.can_edit ? "EDIT" : "VIEW")}
                              className={cn(
                                "h-6 px-2 text-[11px] gap-1",
                                !isCancelled && row.can_edit
                                  ? "border-blue-300 text-blue-700 hover:bg-blue-50"
                                  : "border-slate-300 text-slate-600 hover:bg-slate-50"
                              )}
                            >
                              {!isCancelled && row.can_edit ? (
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
                              title="พิมพ์เอกสาร"
                              onClick={() => handleOpenDetail(row, "VIEW", true)}
                              className="h-6 w-7 p-0 text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </Button>
                            {!isCancelled && row.can_cancel && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                title="ยกเลิกเอกสาร"
                                onClick={() => {
                                  setCancelError("")
                                  setCancelTarget(row)
                                }}
                                className="h-6 w-7 p-0 text-rose-600 border-rose-200 hover:bg-rose-50"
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

          {/* แถบแบ่งหน้าและปุ่มคำสั่งด้านล่างตรึงขอบล่าง */}
          <div className="shrink-0 border-t bg-muted/5">
            <div className="px-4 py-1.5 border-b border-border flex items-center justify-between text-xs">
              <div className="text-muted-foreground">
                ทั้งหมด <span className="font-semibold text-foreground">{documents.length}</span> รายการ (หน้าละ {PAGE_SIZE} แถว) · มูลค่ารวม{" "}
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
            <div className="px-4 py-1.5 bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fetchDocuments(false)}
                  className="h-7 px-3 text-xs gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  รีเฟรช
                </Button>
                <span className="text-[11px] text-muted-foreground hidden xl:inline shrink-0">
                  ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขเอกสาร
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleOpenCreate}
                  className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  รับรถจากขนส่ง (F1)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!pagedDocs[selectedRowIdx]}
                  onClick={() => {
                    const row = pagedDocs[selectedRowIdx]
                    if (row) handleOpenDetail(row, row.status !== "I" && row.can_edit ? "EDIT" : "VIEW")
                  }}
                  className="h-7 px-3 text-xs gap-1.5 border-blue-300 text-blue-700 hover:bg-blue-50"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  แก้ไข (F5)
                </Button>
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
            </div>
          </div>
        </>
      ) : (
        <>
          {/* แถบหัวหน้าจอที่ 2 บอกสถานะโหมดการทำงาน */}
          <div className="shrink-0 px-4 py-2 border-b bg-card flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center">
                <Truck className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {formMode === "CREATE"
                    ? "บันทึกรับรถจากขนส่ง ลงโกดังบริษัท"
                    : formMode === "EDIT"
                    ? `แก้ไขเอกสารรับรถจากขนส่ง เลขที่ ${docNoDisplay}`
                    : `รายละเอียดเอกสารรับรถจากขนส่ง เลขที่ ${docNoDisplay}`}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {formMode === "CREATE"
                    ? "ระบุข้อมูลหัวเอกสารและเลือกรายการรถยนต์ค้างรับจากคลังขนส่ง"
                    : formMode === "EDIT"
                    ? "แก้ไขข้อมูลเอกสารอ้างอิง อุปกรณ์ติดรถ และคำอธิบายรายการ"
                    : "แสดงรายละเอียดการรับรถเข้าคลังและรายการลงบัญชีแยกประเภท"}
                </div>
              </div>
            </div>
            <Badge variant={formMode === "VIEW" ? "secondary" : "default"} className="text-xs">
              {formMode === "CREATE" ? "สร้างเอกสารใหม่" : formMode === "EDIT" ? "กำลังแก้ไขข้อมูล" : "ดูข้อมูลอย่างเดียว"}
            </Badge>
          </div>

          <div className="flex-1 min-h-0 flex flex-col gap-2 p-2.5 overflow-hidden">
            <Icm270HeaderCard
              mode={formMode}
              companies={companies}
              branches={branchesForForm}
              warehouses={warehouses}
              companyCode={companyCode}
              onCompanyChange={(v) => {
                setCompanyCode(v)
                const firstBrn = allBranches.find((b) => b.company_code === v)?.code || "00"
                const nextWhs = allBranches.find((b) => b.company_code === v && b.code === firstBrn)?.default_warehouse || `W${firstBrn}`
                setBranchCode(firstBrn)
                setToWarehouse(nextWhs)
                setDescription(`รับรถจากขนส่งลงคลัง ${nextWhs}`)
                setSelectedChassisSet(new Set())
                loadCreateContext(v, firstBrn, glPeriod, docDate)
              }}
              branchCode={branchCode}
              onBranchChange={(v) => {
                setBranchCode(v)
                const nextWhs = allBranches.find((b) => b.company_code === companyCode && b.code === v)?.default_warehouse || `W${v}`
                setToWarehouse(nextWhs)
                setDescription(`รับรถจากขนส่งลงคลัง ${nextWhs}`)
                loadCreateContext(companyCode, v, glPeriod, docDate)
              }}
              glPeriod={glPeriod}
              onGlPeriodChange={(v) => {
                clearFieldError("glPeriod")
                setGlPeriod(v)
                if (/^\d{2}\/\d{2}$/.test(v.trim())) {
                  loadCreateContext(companyCode, branchCode, v.trim(), docDate)
                }
              }}
              docNoDisplay={docNoDisplay}
              docDate={docDate}
              onDocDateChange={(v) => {
                clearFieldError("docDate")
                setDocDate(v)
                const derived = deriveGlPeriodFromDmy(v)
                setGlPeriod(derived)
                loadCreateContext(companyCode, branchCode, derived, v)
              }}
              fromWarehouseLabel="GD1 — บจก.ยานสยามขนส่ง"
              toWarehouse={toWarehouse}
              onToWarehouseChange={(v) => {
                setToWarehouse(v)
                setDescription(`รับรถจากขนส่งลงคลัง ${v}`)
              }}
              refDocNo={refDocNo}
              onRefDocNoChange={(v) => {
                clearFieldError("refDocNo")
                setRefDocNo(v)
              }}
              refDocDate={refDocDate}
              onRefDocDateChange={(v) => {
                clearFieldError("refDocDate")
                setRefDocDate(v)
              }}
              equipment1={equipment1}
              onEquipment1Change={setEquipment1}
              equipment2={equipment2}
              onEquipment2Change={setEquipment2}
              description={description}
              onDescriptionChange={(v) => {
                clearFieldError("description")
                setDescription(v)
              }}
              guardReason={formMode === "VIEW" ? activeDetail?.guard_reason || "" : ""}
              formError={formError}
              errorFields={errorFields}
            />

            <Icm270DetailTable
              mode={formMode}
              pendingVehicles={pendingVehicles}
              loadingPending={loadingPending}
              selectedChassisSet={selectedChassisSet}
              onToggleChassis={handleToggleChassis}
              pendingSearch={pendingSearch}
              onPendingSearchChange={setPendingSearch}
              onOpenVehicleModal={() => setVehicleModalOpen(true)}
              toWarehouse={toWarehouse}
              detailItems={activeDetail?.items || []}
              glEntries={activeDetail?.gl_entries || []}
              rustproofPos={activeDetail?.rustproof_pos || []}
              hasItemsError={Boolean(errorFields.items)}
            />

            {/* แถบสรุปจำนวนรถและมูลค่าทุนรวม */}
            <div className="shrink-0 rounded-md border bg-card px-4 py-2 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="text-muted-foreground">
                คลังต้นทาง: <span className="font-semibold text-foreground">บจก.ยานสยามขนส่ง</span> → คลังปลายทาง:{" "}
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">{toWarehouse}</span>
              </div>
              <div className="flex items-center gap-4">
                <div>
                  <span className="text-muted-foreground mr-1.5">จำนวนรถ:</span>
                  <span className="font-mono font-bold text-foreground">
                    {selectedFormTotalQty.toLocaleString("th-TH")} คัน
                  </span>
                </div>
                <div className="pl-3 border-l border-border">
                  <span className="text-muted-foreground mr-1.5">มูลค่าทุนรวม:</span>
                  <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(selectedFormTotalCost)} บาท
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวของหน้าจอที่ 2 */}
          <div className="px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <div className="flex items-center gap-2 shrink-0">
              {formMode !== "VIEW" && (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSaveDocument}
                  className="h-7 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {saving ? "กำลังบันทึก..." : formMode === "EDIT" ? "บันทึกการแก้ไข (F1)" : "ยืนยันรับรถลงโกดัง (F1)"}
                </Button>
              )}

              {formMode === "VIEW" && activeDetail?.can_edit && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setFormMode("EDIT")}
                  className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  แก้ไขข้อมูล
                </Button>
              )}

              {formMode !== "CREATE" && activeDetail && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPrintFormType("TRANSFER")
                      setPrintOpen(true)
                    }}
                    className="h-7 px-3 text-xs gap-1.5 font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5 text-emerald-600" />
                    พิมพ์ใบรับโอนรถยนต์
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPrintFormType("RUSTPROOF")
                      setPrintOpen(true)
                    }}
                    className="h-7 px-3 text-xs gap-1.5 font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-600" />
                    พิมพ์ใบอนุมัติพ่นกันสนิมรถใหม่
                  </Button>
                </>
              )}

              {formMode !== "CREATE" && activeDetail?.can_cancel && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelError("")
                    setCancelTarget({
                      status: activeDetail.status,
                      company_code: activeDetail.company_code,
                      branch_code: activeDetail.branch_code,
                      doc_code: activeDetail.doc_code,
                      doc_no: activeDetail.doc_no,
                      doc_no_formatted: activeDetail.doc_no_formatted,
                      doc_date: activeDetail.doc_date,
                      doc_date_formatted: activeDetail.doc_date_formatted,
                      from_warehouse: activeDetail.from_warehouse,
                      from_warehouse_name: activeDetail.from_warehouse_name,
                      to_warehouse: activeDetail.to_warehouse,
                      to_warehouse_name: activeDetail.to_warehouse_name,
                      chassis_no: activeDetail.items[0]?.chassis_no || "",
                      engine_no: activeDetail.items[0]?.engine_no || "",
                      item_code: activeDetail.items[0]?.item_code || "",
                      item_name: activeDetail.items[0]?.item_name || "",
                      color_code: activeDetail.items[0]?.color_code || "",
                      color_name: activeDetail.items[0]?.color_name || "",
                      ref_doc_no: activeDetail.ref_doc_no,
                      ref_doc_date: activeDetail.ref_doc_date,
                      ref_doc_date_formatted: activeDetail.ref_doc_date_formatted,
                      equipment_1: activeDetail.equipment_1,
                      equipment_2: activeDetail.equipment_2,
                      description: activeDetail.description,
                      printed: activeDetail.printed,
                      total_qty: activeDetail.total_qty,
                      total_amount: activeDetail.total_amount,
                      line_count: activeDetail.items.length,
                      supports_rustproof: activeDetail.supports_rustproof,
                      can_edit: activeDetail.can_edit,
                      can_cancel: activeDetail.can_cancel,
                      guard_reason: activeDetail.guard_reason,
                    })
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

      <Icm270PendingVehicleModal
        open={vehicleModalOpen}
        onClose={() => setVehicleModalOpen(false)}
        vehicles={pendingVehicles}
        onSelectVehicle={(v) => {
          clearFieldError("items")
          setSelectedChassisSet((prev) => new Set(prev).add(v.chassis_no))
        }}
      />

      <Icm270CancelDialog
        target={cancelTarget}
        cancelling={cancelling}
        errorMsg={cancelError}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <Icm270PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        detail={activeDetail}
        initialFormType={printFormType}
        onMarkedPrinted={() => {
          setActiveDetail((prev) => (prev ? { ...prev, printed: true } : prev))
        }}
      />
    </div>
  )
}
