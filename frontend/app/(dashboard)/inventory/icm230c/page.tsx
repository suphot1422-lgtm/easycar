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
  Icm230DocumentDetail,
  Icm230DocumentSummary,
  Icm230GlLine,
  Icm230LineItem,
  LookupOption,
  WorkshopVehicleLookupItem,
  defaultToWhsForBranch,
  derivePeriodFromDmy,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Icm230FilterBar } from "./Icm230FilterBar"
import { Icm230HeaderCard } from "./Icm230HeaderCard"
import { Icm230DetailTable, Icm230TabKey } from "./Icm230DetailTable"
import { Icm230CancelDialog, Icm230LookupKind, Icm230LookupModal } from "./Icm230Modals"
import { Icm230PrintModal } from "./Icm230PrintModal"

const PAGE_SIZE = 10

export default function Icm230ReceiveFromWorkshopPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")
  const [activeTab, setActiveTab] = useState<Icm230TabKey>("ITEMS")

  // ข้อมูลรหัสพื้นฐาน
  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [allBranches, setAllBranches] = useState<BranchOption[]>([{ code: "00", company_code: "99", name: "สำนักงานใหญ่" }])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([
    { code: "GD3", name: "อู่ต่อเติม (คลังหลัก)" },
    { code: "W00", name: "ระยอง" },
    { code: "W01", name: "ปลวกแดง" },
  ])
  const [colors, setColors] = useState<LookupOption[]>([])

  // ตัวกรองหน้าตารางหลัก
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("ALL")
  const [filterFromWhs, setFilterFromWhs] = useState("ALL")
  const [filterToWhs, setFilterToWhs] = useState("ALL")
  const [dateFrom, setDateFrom] = useState<string>(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDmy())
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [actionModeFilter, setActionModeFilter] = useState<"ALL" | "EDITABLE" | "LOCKED">("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  // ข้อมูลรายการหน้าตารางหลัก
  const [documents, setDocuments] = useState<Icm230DocumentSummary[]>([])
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
  const [docCode, setDocCode] = useState("221")
  const [period, setPeriod] = useState(() => derivePeriodFromDmy(getTodayDmy()))
  const [docNoDisplay, setDocNoDisplay] = useState("")
  const [editingDocNo, setEditingDocNo] = useState<number | null>(null)
  const [docDate, setDocDate] = useState(() => getTodayDmy())
  const [fromWhs, setFromWhs] = useState("GD3")
  const [toWhs, setToWhs] = useState("W00")
  const [frameNo, setFrameNo] = useState("")
  const [engineNo, setEngineNo] = useState("")
  const [colorCode, setColorCode] = useState("")
  const [refDoc, setRefDoc] = useState("")
  const [refDate, setRefDate] = useState("")
  const [transferAmount, setTransferAmount] = useState(0)
  const [description, setDescription] = useState("")
  const [remarks1, setRemarks1] = useState("")
  const [remarks2, setRemarks2] = useState("")
  const [items, setItems] = useState<Icm230LineItem[]>([])
  const [selectedVehicles, setSelectedVehicles] = useState<WorkshopVehicleLookupItem[]>([])
  const [originalEditVehicles, setOriginalEditVehicles] = useState<WorkshopVehicleLookupItem[]>([])
  const [glEntries, setGlEntries] = useState<Icm230GlLine[]>([])
  const [canEditCurrent, setCanEditCurrent] = useState(false)
  const [canCancelCurrent, setCanCancelCurrent] = useState(false)
  const [currentSummaryForCancel, setCurrentSummaryForCancel] = useState<Icm230DocumentSummary | null>(null)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  // ค้นหาและพิมพ์
  const [lookupKind, setLookupKind] = useState<Icm230LookupKind>(null)
  const [lookupWhsFilter, setLookupWhsFilter] = useState("ALL")
  const [workshopVehicles, setWorkshopVehicles] = useState<WorkshopVehicleLookupItem[]>([])
  const [loadingVehicles, setLoadingVehicles] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<Icm230DocumentSummary | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState("")
  const [printOpen, setPrintOpen] = useState(false)
  const [printDetail, setPrintDetail] = useState<Icm230DocumentDetail | null>(null)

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
    const out = allBranches.filter((b) => filterCompany === "ALL" || !b.company_code || b.company_code === filterCompany)
    return out.length > 0 ? out : [{ code: "00", name: "สำนักงานใหญ่" }]
  }, [allBranches, filterCompany])

  const branchesForForm = useMemo(() => {
    const out = allBranches.filter((b) => !b.company_code || b.company_code === companyCode)
    return out.length > 0 ? out : [{ code: "00", name: "สำนักงานใหญ่" }]
  }, [allBranches, companyCode])

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const res = await fetch("/api/v1/inv/icm230/options")
        if (!res.ok) return
        const d = await res.json()
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches) && d.branches.length > 0) setAllBranches(d.branches)
        if (Array.isArray(d.warehouses) && d.warehouses.length > 0) setWarehouses(d.warehouses)
        if (Array.isArray(d.colors)) setColors(d.colors)
      } catch {
        // คงค่าเริ่มต้นไว้เมื่อโหลดตัวเลือกไม่สำเร็จ
      }
    }
    loadOptions()
  }, [])

  const fetchDocuments = useCallback(async (resetPage = true) => {
    setListError("")
    setLoadingList(true)
    try {
      const qs = new URLSearchParams({
        company: filterCompany,
        branch: filterBranch,
        doc_code: "221",
        from_whs: filterFromWhs,
        to_whs: filterToWhs,
        status: statusFilter,
        action_mode: actionModeFilter,
        limit: "500",
      })
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`/api/v1/inv/icm230?${qs.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถโหลดรายการเอกสารรับรถจากอู่ต่อเติมได้")
      }
      const d = await res.json()
      setDocuments(Array.isArray(d.items) ? d.items : [])
      setTotalQtySum(Number(d.total_qty) || 0)
      setTotalAmountSum(Number(d.total_amount) || 0)
      if (resetPage) {
        setPage(1)
        setSelectedRowIdx(0)
      }
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoadingList(false)
    }
  }, [filterCompany, filterBranch, filterFromWhs, filterToWhs, statusFilter, actionModeFilter, dateFrom, dateTo, searchQuery])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDocuments(true)
    }, 160)
    return () => clearTimeout(timer)
  }, [fetchDocuments])

  const loadWorkshopVehicles = useCallback(async (cmp: string, whsFilter: string) => {
    setLoadingVehicles(true)
    try {
      const qs = new URLSearchParams({ company_code: cmp || "99", limit: "200" })
      if (whsFilter && whsFilter !== "ALL") qs.set("from_whs", whsFilter)
      const res = await fetch(`/api/v1/inv/icm230/lookups/workshop-vehicles?${qs.toString()}`)
      if (res.ok) {
        const rows = await res.json()
        setWorkshopVehicles(Array.isArray(rows) ? rows : [])
      }
    } catch {
      // คงรายการเดิมกรณีเครือข่ายขัดข้อง
    } finally {
      setLoadingVehicles(false)
    }
  }, [])

  useEffect(() => {
    if (screen !== "FORM" || formMode !== "CREATE") return
    let active = true
    const run = async () => {
      try {
        const qs = new URLSearchParams({ company_code: companyCode, branch_code: branchCode, doc_code: docCode })
        if (docDate.trim()) qs.set("doc_date", docDate.trim())
        const res = await fetch(`/api/v1/inv/icm230/next-doc-no?${qs.toString()}`)
        if (res.ok && active) {
          const d = await res.json()
          setDocNoDisplay(d.next_doc_no || "")
        }
      } catch {
        // ไม่ต้องแจ้งเตือนระหว่างพรีวิวเลขเอกสาร
      }
    }
    run()
    return () => { active = false }
  }, [screen, formMode, companyCode, branchCode, docCode, docDate])

  const makeItemKey = (frameNo?: string, itemCode?: string) =>
    `${(frameNo || "").trim().toUpperCase()}|${(itemCode || "").trim().toUpperCase()}`

  const displayWorkshopVehicles = useMemo<WorkshopVehicleLookupItem[]>(() => {
    const base = workshopVehicles.filter((v) => !fromWhs || v.current_whs === fromWhs)
    const list = base.length > 0 ? base : workshopVehicles
    if (formMode === "EDIT" && originalEditVehicles.length > 0) {
      const origKeys = new Set(originalEditVehicles.map((o) => makeItemKey(o.frame_no, o.item_code)))
      return [...originalEditVehicles, ...list.filter((v) => !origKeys.has(makeItemKey(v.frame_no, v.item_code)))]
    }
    return list
  }, [workshopVehicles, fromWhs, formMode, originalEditVehicles])

  const syncHeaderFromSelection = useCallback(
    (nextList: WorkshopVehicleLookupItem[]) => {
      setErrorFields({})
      setFormError("")
      if (nextList.length === 0) {
        setFrameNo("")
        setEngineNo("")
        setColorCode("")
        setRefDoc("")
        setRefDate("")
        setDescription(`รับเข้า ${toWhs} จาก ${fromWhs}`)
        setItems([])
        setGlEntries([])
        return
      }
      const first = nextList[0]
      const nextFrom = first.current_whs || fromWhs || "GD3"
      const nextTo = first.expected_to_whs || toWhs
      setFrameNo(first.frame_no)
      setEngineNo(first.engine_no || "")
      setColorCode(first.color_code || "")
      setFromWhs(nextFrom)
      if (nextList.length === 1 && first.expected_to_whs) setToWhs(first.expected_to_whs)
      setRefDoc(nextList.length === 1 ? first.ref_doc || "" : "")
      setRefDate(nextList.length === 1 && first.ref_doc && first.ref_date ? first.ref_date : "")
      setDescription(`รับเข้า ${nextTo} จาก ${nextFrom}`)
      setItems(
        nextList.map((v, idx) => ({
          seq_no: (idx + 1) * 10,
          status: "A",
          frame_no: v.frame_no,
          engine_no: v.engine_no || "",
          item_code: v.item_code || "",
          item_name: v.item_name || "",
          unit_name: "คัน",
          item_class: "",
          color_code: v.color_code || "",
          color_name: v.color_name || "",
          from_whs: v.current_whs || nextFrom,
          to_whs: v.expected_to_whs || toWhs,
          qty: v.qty || 1,
          qty2: 0,
          cost1: v.unit_cost || 0,
          cost2: 0,
          unit_cost: v.unit_cost || 0,
          total_amount: v.unit_cost || 0,
        }))
      )
      setGlEntries([])
    },
    [fromWhs, toWhs]
  )

  const handleToggleVehicle = useCallback(
    (v: WorkshopVehicleLookupItem) => {
      if (isReadOnly) return
      const key = makeItemKey(v.frame_no, v.item_code)
      const fKey = v.frame_no.trim().toUpperCase()
      setSelectedVehicles((prev) => {
        const exists = prev.some((x) => makeItemKey(x.frame_no, x.item_code) === key)
        const next =
          formMode === "EDIT"
            ? exists
              ? prev.filter((x) => makeItemKey(x.frame_no, x.item_code) !== key)
              : prev.some((x) => x.frame_no.trim().toUpperCase() === fKey)
                ? [...prev, v]
                : [v]
            : exists
              ? prev.filter((x) => makeItemKey(x.frame_no, x.item_code) !== key)
              : [...prev, v]
        syncHeaderFromSelection(next)
        return next
      })
    },
    [isReadOnly, formMode, syncHeaderFromSelection]
  )

  const handleToggleAllVisible = useCallback(
    (visible: WorkshopVehicleLookupItem[], checked: boolean) => {
      if (isReadOnly || formMode === "EDIT") return
      const visKeys = new Set(visible.map((v) => makeItemKey(v.frame_no, v.item_code)))
      setSelectedVehicles((prev) => {
        const next = !checked
          ? prev.filter((x) => !visKeys.has(makeItemKey(x.frame_no, x.item_code)))
          : [
              ...prev,
              ...visible.filter(
                (v) => !prev.some((x) => makeItemKey(x.frame_no, x.item_code) === makeItemKey(v.frame_no, v.item_code))
              ),
            ]
        syncHeaderFromSelection(next)
        return next
      })
    },
    [isReadOnly, formMode, syncHeaderFromSelection]
  )

  const applySelectedVehicle = useCallback(
    (v: WorkshopVehicleLookupItem) => {
      if (isReadOnly) return
      const fKey = v.frame_no.trim().toUpperCase()
      const wKey = v.current_whs.trim().toUpperCase()
      const matching = workshopVehicles.filter(
        (x) =>
          x.frame_no.trim().toUpperCase() === fKey &&
          (!wKey || x.current_whs.trim().toUpperCase() === wKey)
      )
      const toSelect = matching.length > 0 ? matching : [v]
      setSelectedVehicles((prev) => {
        let next: WorkshopVehicleLookupItem[]
        if (formMode === "EDIT") {
          next = toSelect
        } else {
          const existingKeys = new Set(prev.map((x) => makeItemKey(x.frame_no, x.item_code)))
          const additions = toSelect.filter((x) => !existingKeys.has(makeItemKey(x.frame_no, x.item_code)))
          next = [...prev, ...additions]
        }
        syncHeaderFromSelection(next)
        return next
      })
    },
    [isReadOnly, formMode, workshopVehicles, syncHeaderFromSelection]
  )

  const handleFrameBlur = useCallback(async () => {
    const f = frameNo.trim().toUpperCase()
    if (!f || isReadOnly) return
    try {
      const qs = new URLSearchParams({ company_code: companyCode, from_whs: fromWhs || "ALL", search: f, limit: "20" })
      const res = await fetch(`/api/v1/inv/icm230/lookups/workshop-vehicles?${qs.toString()}`)
      if (!res.ok) return
      const rows: WorkshopVehicleLookupItem[] = await res.json()
      const exact = rows.find((x) => x.frame_no.toUpperCase() === f)
      if (exact) {
        if (exact.is_locked_stock) {
          setErrorFields((prev) => ({ ...prev, frameNo: true }))
          setFormError(`รถยนต์เลขคัสซี ${f} ถูกล็อกหรือจองขายแล้ว ไม่สามารถรับโอนได้`)
          return
        }
        applySelectedVehicle(exact)
      }
    } catch {
      // ปล่อยให้ตรวจสอบตอนบันทึก
    }
  }, [frameNo, isReadOnly, companyCode, fromWhs, applySelectedVehicle])

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const handleOpenCreate = useCallback(() => {
    const today = getTodayDmy()
    const brn = filterBranch === "ALL" ? "00" : filterBranch
    const cmp = filterCompany === "ALL" ? "99" : filterCompany
    const defTo = defaultToWhsForBranch(brn)
    const defFrom = warehouses.some((w) => w.code === "GD3") ? "GD3" : warehouses[0]?.code || "GD3"
    setFormMode("CREATE")
    setActiveTab("ITEMS")
    setCompanyCode(cmp)
    setBranchCode(brn)
    setDocCode("221")
    setPeriod(derivePeriodFromDmy(today))
    setDocNoDisplay("")
    setEditingDocNo(null)
    setDocDate(today)
    setFromWhs(defFrom)
    setToWhs(defTo)
    setFrameNo("")
    setEngineNo("")
    setColorCode("")
    setRefDoc("")
    setRefDate("")
    setTransferAmount(0)
    setDescription(`รับเข้า ${defTo} จาก ${defFrom}`)
    setRemarks1("")
    setRemarks2("")
    setItems([])
    setSelectedVehicles([])
    setOriginalEditVehicles([])
    setGlEntries([])
    setCanEditCurrent(false)
    setCanCancelCurrent(false)
    setCurrentSummaryForCancel(null)
    setFormError("")
    setErrorFields({})
    setScreen("FORM")
    loadWorkshopVehicles(cmp, "GD3")
  }, [filterBranch, filterCompany, warehouses, loadWorkshopVehicles])

  const handleOpenDetail = useCallback(async (rec: Icm230DocumentSummary, targetMode: "VIEW" | "EDIT", autoPrint = false) => {
    setListError("")
    try {
      const qs = new URLSearchParams({ company: rec.company_code, branch: rec.branch_code })
      const res = await fetch(`/api/v1/inv/icm230/${encodeURIComponent(rec.doc_code)}/${rec.doc_no}?${qs.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถเปิดรายละเอียดเอกสารได้")
      }
      const d: Icm230DocumentDetail = await res.json()
      if (autoPrint) {
        setPrintDetail(d)
        setPrintOpen(true)
        return
      }
      const effectiveMode = targetMode === "EDIT" && !d.is_editable ? "VIEW" : targetMode
      setFormMode(effectiveMode)
      setActiveTab("ITEMS")
      setCompanyCode(d.company_code)
      setBranchCode(d.branch_code)
      setDocCode(d.doc_code)
      setPeriod(d.period)
      setDocNoDisplay(d.doc_no_display)
      setEditingDocNo(d.doc_no)
      setDocDate(d.doc_date_formatted)
      setFromWhs(d.from_whs)
      setToWhs(d.to_whs)
      setFrameNo(d.frame_no)
      setEngineNo(d.engine_no)
      setColorCode(d.color_code)
      setRefDoc(d.ref_doc)
      setRefDate(d.ref_doc ? d.ref_date_formatted || "" : "")
      setTransferAmount(d.transfer_amount || 0)
      setDescription(d.description)
      setRemarks1(d.remarks_1)
      setRemarks2(d.remarks_2)
      const dItems = d.items || []
      setItems(dItems)
      const savedVehicles: WorkshopVehicleLookupItem[] =
        dItems.length > 0
          ? dItems.map((ln) => ({
              frame_no: ln.frame_no || d.frame_no,
              engine_no: ln.engine_no || d.engine_no,
              current_whs: ln.from_whs || d.from_whs,
              current_whs_name: d.from_whs_name,
              item_code: ln.item_code || "",
              item_name: ln.item_name || "",
              color_code: ln.color_code || d.color_code,
              color_name: ln.color_name || d.color_name,
              qty: ln.qty || 1,
              unit_cost: ln.unit_cost || 0,
              stock_line_count: 1,
              is_locked_stock: false,
              ref_doc: d.ref_doc || "",
              ref_date: d.ref_date_formatted || "",
              expected_to_whs: ln.to_whs || d.to_whs,
            }))
          : d.frame_no
            ? [
                {
                  frame_no: d.frame_no,
                  engine_no: d.engine_no,
                  current_whs: d.from_whs,
                  current_whs_name: d.from_whs_name,
                  item_code: "",
                  item_name: "",
                  color_code: d.color_code,
                  color_name: d.color_name,
                  qty: d.total_qty || 1,
                  unit_cost: d.total_amount || 0,
                  stock_line_count: 1,
                  is_locked_stock: false,
                  ref_doc: d.ref_doc || "",
                  ref_date: d.ref_date_formatted || "",
                  expected_to_whs: d.to_whs,
                },
              ]
            : []
      setSelectedVehicles(savedVehicles)
      setOriginalEditVehicles(savedVehicles)
      setGlEntries(d.gl_entries || [])
      setCanEditCurrent(d.is_editable)
      setCanCancelCurrent(d.is_cancellable)
      setCurrentSummaryForCancel(rec)
      setPrintDetail(d)
      setFormError(targetMode === "EDIT" && !d.is_editable ? d.lock_reason || "เอกสารนี้ไม่สามารถแก้ไขได้" : "")
      setErrorFields({})
      setScreen("FORM")
      if (effectiveMode === "EDIT") loadWorkshopVehicles(d.company_code, d.from_whs || "GD3")
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "ไม่สามารถเปิดเอกสารได้")
    }
  }, [loadWorkshopVehicles])

  const handleSaveDocument = useCallback(async () => {
    setFormError("")
    setErrorFields({})

    if (!docDate.trim()) {
      setErrorFields({ docDate: true })
      setFormError("กรุณาระบุวันที่เอกสาร")
      return
    }
    if (!period.trim() || !/^\d{2}\/\d{2}$/.test(period.trim())) {
      setErrorFields({ period: true })
      setFormError("รูปแบบงวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป")
      return
    }
    if (!fromWhs.trim()) {
      setErrorFields({ fromWhs: true })
      setFormError("กรุณาเลือกคลังต้นทาง")
      return
    }
    if (!toWhs.trim()) {
      setErrorFields({ toWhs: true })
      setFormError("กรุณาเลือกคลังปลายทาง")
      return
    }
    if (fromWhs === toWhs) {
      setErrorFields({ fromWhs: true, toWhs: true })
      setFormError("คลังต้นทางและคลังปลายทางต้องไม่ซ้ำกัน")
      return
    }
    if (selectedVehicles.length === 0) {
      setErrorFields({ items: true })
      setFormError("กรุณาติ๊กเลือกรถยนต์ค้างรับจากตารางด้านล่างอย่างน้อย 1 คัน")
      return
    }

    setSaving(true)
    try {
      if (formMode === "EDIT" && editingDocNo) {
        const v = selectedVehicles[0]
        const payload = {
          company_code: companyCode,
          branch_code: branchCode,
          doc_code: docCode,
          period: period.trim(),
          doc_date: docDate.trim(),
          frame_no: v.frame_no.trim(),
          engine_no: (v.engine_no || engineNo).trim(),
          color_code: (v.color_code || colorCode).trim(),
          from_whs: (v.current_whs || fromWhs).trim(),
          to_whs: toWhs.trim(),
          ref_doc: (v.ref_doc || refDoc).trim(),
          ref_date: (v.ref_doc || refDoc).trim() ? (v.ref_date || refDate).trim() : "",
          transfer_amount: Number(transferAmount) || 0,
          remarks_1: remarks1.trim(),
          remarks_2: remarks2.trim(),
          description: description.trim() || `รับเข้า ${toWhs} จาก ${v.current_whs || fromWhs}`,
          items: selectedVehicles.map((item) => ({
            frame_no: item.frame_no.trim(),
            engine_no: (item.engine_no || engineNo).trim(),
            item_code: (item.item_code || "").trim(),
            item_name: (item.item_name || "").trim(),
            color_code: (item.color_code || colorCode).trim(),
            color_name: (item.color_name || "").trim(),
            from_whs: (item.current_whs || fromWhs).trim(),
            to_whs: toWhs.trim(),
            qty: Number(item.qty) || 1,
            unit_cost: Number(item.unit_cost) || 0,
          })),
        }
        const res = await fetch(`/api/v1/inv/icm230/${encodeURIComponent(docCode)}/${editingDocNo}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setFormError(typeof data.detail === "string" ? data.detail : "ไม่สามารถบันทึกการแก้ไขได้")
          return
        }
        setListSuccess(data.message || `บันทึกการแก้ไขเลขที่ ${formatDocNo(data.doc_no)} สำเร็จ`)
        setPrintDetail(data as Icm230DocumentDetail)
        setScreen("LIST")
        setPrintOpen(true)
        await fetchDocuments(false)
        return
      }

      const groupedByFrame = new Map<string, WorkshopVehicleLookupItem[]>()
      for (const v of selectedVehicles) {
        const fk = v.frame_no.trim().toUpperCase()
        if (!groupedByFrame.has(fk)) groupedByFrame.set(fk, [])
        groupedByFrame.get(fk)!.push(v)
      }
      const frameGroups = Array.from(groupedByFrame.values())
      const savedDocNos: string[] = []
      let lastDetail: Icm230DocumentDetail | null = null
      for (const grp of frameGroups) {
        const v = grp[0]
        const srcWhs = (v.current_whs || fromWhs || "GD3").trim()
        const dstWhs = (toWhs || v.expected_to_whs).trim()
        const payload = {
          company_code: companyCode,
          branch_code: branchCode,
          doc_code: docCode,
          period: period.trim(),
          doc_date: docDate.trim(),
          frame_no: v.frame_no.trim(),
          engine_no: (v.engine_no || "").trim(),
          color_code: (v.color_code || "").trim(),
          from_whs: srcWhs,
          to_whs: dstWhs,
          ref_doc: (v.ref_doc || "").trim(),
          ref_date: v.ref_doc ? (v.ref_date || "").trim() : "",
          transfer_amount: frameGroups.length === 1 ? Number(transferAmount) || 0 : 0,
          remarks_1: remarks1.trim(),
          remarks_2: remarks2.trim(),
          description:
            frameGroups.length === 1 && description.trim()
              ? description.trim()
              : `รับเข้า ${dstWhs} จาก ${srcWhs}`,
          items: grp.map((item) => ({
            frame_no: item.frame_no.trim(),
            engine_no: (item.engine_no || "").trim(),
            item_code: (item.item_code || "").trim(),
            item_name: (item.item_name || "").trim(),
            color_code: (item.color_code || "").trim(),
            color_name: (item.color_name || "").trim(),
            from_whs: srcWhs,
            to_whs: dstWhs,
            qty: Number(item.qty) || 1,
            unit_cost: Number(item.unit_cost) || 0,
          })),
        }
        const res = await fetch("/api/v1/inv/icm230", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          const msg = typeof data.detail === "string" ? data.detail : "ไม่สามารถบันทึกเอกสารได้"
          setFormError(
            savedDocNos.length > 0
              ? `บันทึกสำเร็จแล้ว ${savedDocNos.length} คัน (${savedDocNos.join(", ")}) แต่คัสซี ${v.frame_no} ไม่สำเร็จ: ${msg}`
              : `คัสซี ${v.frame_no}: ${msg}`
          )
          if (savedDocNos.length > 0) {
            await fetchDocuments(false)
            loadWorkshopVehicles(companyCode, fromWhs || "GD3")
          }
          return
        }
        savedDocNos.push(formatDocNo(Number(data.doc_no || 0)))
        lastDetail = data as Icm230DocumentDetail
      }

      setListSuccess(
        savedDocNos.length === 1
          ? `บันทึกรับรถจากอู่ต่อเติม เลขที่ ${savedDocNos[0]} สำเร็จ`
          : `บันทึกรับรถจากอู่ต่อเติมสำเร็จ ${savedDocNos.length} คัน (เลขที่ ${savedDocNos.join(", ")})`
      )
      if (lastDetail) setPrintDetail(lastDetail)
      setScreen("LIST")
      if (savedDocNos.length === 1 && lastDetail) setPrintOpen(true)
      await fetchDocuments(false)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSaving(false)
    }
  }, [
    docDate, period, fromWhs, toWhs, selectedVehicles, colorCode, companyCode, branchCode, docCode,
    engineNo, refDoc, refDate, transferAmount, remarks1, remarks2, description,
    formMode, editingDocNo, fetchDocuments, loadWorkshopVehicles,
  ])

  const handleConfirmCancel = useCallback(async () => {
    if (!cancelTarget) return
    setCancelling(true)
    setCancelError("")
    try {
      const qs = new URLSearchParams({ company: cancelTarget.company_code, branch: cancelTarget.branch_code })
      const res = await fetch(
        `/api/v1/inv/icm230/${encodeURIComponent(cancelTarget.doc_code)}/${cancelTarget.doc_no}/cancel?${qs.toString()}`,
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
      await fetchDocuments(false)
    } catch (e: unknown) {
      setCancelError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    } finally {
      setCancelling(false)
    }
  }, [cancelTarget, fetchDocuments])

  const totalPages = Math.max(1, Math.ceil(documents.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedDocs = useMemo(
    () => documents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [documents, safePage]
  )
  const selectedDoc = pagedDocs[selectedRowIdx] || null

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lookupKind || cancelTarget || printOpen) return
      if (screen === "LIST") {
        if (e.key === "ArrowDown") {
          e.preventDefault()
          setSelectedRowIdx((prev) => Math.min(Math.max(0, pagedDocs.length - 1), prev + 1))
        } else if (e.key === "ArrowUp") {
          e.preventDefault()
          setSelectedRowIdx((prev) => Math.max(0, prev - 1))
        } else if (e.key === "F1") {
          e.preventDefault()
          handleOpenCreate()
        } else if (e.key === "F5" || (e.key === "Enter" && document.activeElement?.tagName !== "INPUT")) {
          if (selectedDoc) {
            e.preventDefault()
            handleOpenDetail(selectedDoc, selectedDoc.is_editable ? "EDIT" : "VIEW")
          }
        } else if (e.key === "F8") {
          e.preventDefault()
          if (selectedDoc) handleOpenDetail(selectedDoc, "VIEW", true)
        } else if (e.key === "F4") {
          e.preventDefault()
          if (selectedDoc && selectedDoc.is_cancellable) {
            setCancelError("")
            setCancelTarget(selectedDoc)
          }
        } else if (e.key === "F3") {
          e.preventDefault()
          handleExitProgram()
        }
      } else {
        if (e.key === "F9" && !e.shiftKey && !isReadOnly && !saving) {
          e.preventDefault()
          handleSaveDocument()
        } else if ((e.key === "F21" || (e.key === "F9" && e.shiftKey)) && !isReadOnly && formMode === "EDIT" && canCancelCurrent && currentSummaryForCancel) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget(currentSummaryForCancel)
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
    lookupKind, cancelTarget, printOpen, screen, pagedDocs.length, selectedDoc,
    handleOpenCreate, handleOpenDetail, handleExitProgram, isReadOnly, saving,
    handleSaveDocument, formMode, canCancelCurrent, currentSummaryForCancel,
  ])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {screen === "LIST" ? (
        <>
          {/* หัวหน้าจอหลักแบบ Zero-Action Header ภาษาไทยล้วน */}
          <div className="shrink-0 border-b bg-card px-4 py-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4 text-emerald-600" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  บันทึก/แก้ไข รับรถจากอู่ต่อเติม
                </h1>
                <p className="text-[11px] text-muted-foreground">
                  ทั้งหมด <span className="font-semibold text-foreground">{documents.length}</span> รายการ · รวมจำนวน{" "}
                  <span className="font-mono font-bold text-foreground">{totalQtySum.toLocaleString("th-TH")}</span> คัน · มูลค่าทุนรวม{" "}
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(totalAmountSum)}
                  </span>{" "}
                  บาท
                </p>
              </div>
            </div>
          </div>

          <div className="shrink-0 p-2.5 pb-1.5">
            <Icm230FilterBar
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
              onShowAllDates={() => {
                setDateFrom("")
                setDateTo("")
              }}
              onResetDefaults={() => {
                setFilterCompany("99")
                setFilterBranch("ALL")
                setFilterFromWhs("ALL")
                setFilterToWhs("ALL")
                setDateFrom(getCurrentMonthStartDmy())
                setDateTo(getTodayDmy())
                setStatusFilter("ALL")
                setActionModeFilter("ALL")
                setSearchQuery("")
                setListError("")
              }}
              listError={listError}
              listSuccess={listSuccess}
              onDismissSuccess={() => setListSuccess("")}
            />
          </div>

          {/* ตารางรายการหลักเลื่อน Scroll ภายในเท่านั้น (แสดงหน้าละ 10 แถว) */}
          <div className="flex-1 min-h-0 overflow-auto border-y border-border bg-card mx-2.5 border-x rounded-t-md">
            <Table className="text-xs">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-border shadow-xs">
                <TableRow className="text-[11px]">
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="w-28 font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 font-bold">วันที่</TableHead>
                  <TableHead className="w-32 font-bold">ต้นทาง (อู่)</TableHead>
                  <TableHead className="w-32 font-bold">ปลายทาง (คลัง)</TableHead>
                  <TableHead className="w-44 font-bold">เลขคัสซี / เลขเครื่อง</TableHead>
                  <TableHead className="min-w-[180px] font-bold">รุ่นรถยนต์ / สี</TableHead>
                  <TableHead className="w-16 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-28 text-right font-bold">มูลค่าทุน</TableHead>
                  <TableHead className="w-24 text-right font-bold">ค่าขนส่ง</TableHead>
                  <TableHead className="w-36 text-center font-bold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingList ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-32 text-center text-muted-foreground">
                      กำลังโหลดรายการเอกสารรับรถจากอู่ต่อเติม...
                    </TableCell>
                  </TableRow>
                ) : pagedDocs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-32 text-center text-muted-foreground">
                      ไม่พบรายการเอกสารรับรถจากอู่ต่อเติมตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedDocs.map((rec, idx) => {
                    const rowNo = (safePage - 1) * PAGE_SIZE + idx + 1
                    const isSelected = idx === selectedRowIdx
                    const isCancelled = rec.status === "I"
                    return (
                      <TableRow
                        key={`${rec.company_code}-${rec.branch_code}-${rec.doc_code}-${rec.doc_no}`}
                        onClick={() => setSelectedRowIdx(idx)}
                        onDoubleClick={() => handleOpenDetail(rec, rec.is_editable ? "EDIT" : "VIEW")}
                        title="ดับเบิลคลิกเพื่อดูรายละเอียดหรือแก้ไขเอกสาร"
                        className={cn(
                          "cursor-pointer transition-colors",
                          isSelected
                            ? "bg-blue-50/90 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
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
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatDocNo(rec.doc_no)}
                        </TableCell>
                        <TableCell className="font-mono">{rec.doc_date_formatted}</TableCell>
                        <TableCell>
                          <span className="font-mono font-semibold mr-1">{rec.from_whs}</span>
                          <span className="text-muted-foreground">{rec.from_whs_name}</span>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 mr-1">{rec.to_whs}</span>
                          <span className="text-muted-foreground">{rec.to_whs_name}</span>
                        </TableCell>
                        <TableCell>
                          <div className="font-mono font-semibold">{rec.frame_no}</div>
                          {rec.engine_no && <div className="font-mono text-[11px] text-muted-foreground">{rec.engine_no}</div>}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium truncate max-w-[220px]">{rec.item_name || rec.item_code}</div>
                          <div className="text-[11px] text-muted-foreground">
                            สี {rec.color_code} {rec.color_name ? `— ${rec.color_name}` : ""}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono">{(rec.qty || 0).toLocaleString("th-TH")}</TableCell>
                        <TableCell className="text-right font-mono font-semibold">{formatCurrency(rec.total_amount)}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(rec.transfer_amount)}</TableCell>
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenDetail(rec, rec.is_editable ? "EDIT" : "VIEW")}
                              className={cn(
                                "h-6 px-2 text-[11px] gap-1",
                                rec.is_editable ? "border-blue-300 text-blue-700 hover:bg-blue-50" : "border-slate-300 text-slate-600"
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
                              title="พิมพ์เอกสาร"
                              onClick={() => handleOpenDetail(rec, "VIEW", true)}
                              className="h-6 w-6 p-0 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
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
                                className="h-6 w-6 p-0 text-rose-600 border-rose-200 hover:bg-rose-50"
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

          {/* แถบแบ่งหน้าตาราง 10 แถว/หน้า */}
          <div className="shrink-0 mx-2.5 px-4 py-1.5 border-x border-b rounded-b-md bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between text-xs">
            <div className="text-muted-foreground">
              แสดงหน้าละ {PAGE_SIZE} รายการ · ทั้งหมด <span className="font-semibold text-foreground">{documents.length}</span> รายการ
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

          {/* Sticky Footer แถวเดียวของหน้าจอที่ 1 */}
          <div className="shrink-0 mt-2 px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] text-muted-foreground hidden sm:inline">
                ดับเบิลคลิกแถวเพื่อแก้ไขหรือดูข้อมูล
              </span>
              {selectedDoc && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenDetail(selectedDoc, selectedDoc.is_editable ? "EDIT" : "VIEW")}
                    className="h-7 px-2.5 text-xs gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                    {selectedDoc.is_editable ? "แก้ไข (F5)" : "ดูข้อมูล (F5)"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenDetail(selectedDoc, "VIEW", true)}
                    className="h-7 px-2.5 text-xs gap-1"
                  >
                    <Printer className="w-3.5 h-3.5 text-emerald-600" />
                    พิมพ์ (F8)
                  </Button>
                  {selectedDoc.is_cancellable && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCancelError("")
                        setCancelTarget(selectedDoc)
                      }}
                      className="h-7 px-2.5 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      ยกเลิก (F4)
                    </Button>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                onClick={handleOpenCreate}
                className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มรายการ (F1)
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
        </>
      ) : (
        <>
          {/* แถบหัวหน้าจอที่ 2 แบบกะทัดรัด (ไม่มีป้าย ENTRY / ไม่มีแถบสีดำ) */}
          <div className="shrink-0 border-b bg-card px-4 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {formMode === "CREATE"
                    ? "บันทึกรับรถจากอู่ต่อเติม"
                    : formMode === "EDIT"
                    ? `แก้ไขรับรถจากอู่ต่อเติม เลขที่ ${formatDocNo(editingDocNo)}`
                    : `แสดงรายละเอียดรับรถจากอู่ต่อเติม เลขที่ ${formatDocNo(editingDocNo)}`}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {formMode === "VIEW"
                    ? "โหมดดูข้อมูลอย่างเดียว — ตรวจสอบรายละเอียดหรือสั่งพิมพ์ใบรับโอนรถยนต์"
                    : "ระบุหรือค้นหาเลขคัสซีรถยนต์จากคลังอู่ต่อเติม เพื่อโอนรับกลับเข้าคลังสาขา"}
                </div>
              </div>
            </div>
            <Badge variant={formMode === "VIEW" ? "secondary" : "default"} className="text-xs">
              {formMode === "CREATE" ? "สร้างเอกสารใหม่" : formMode === "EDIT" ? "กำลังแก้ไขข้อมูล" : "ดูข้อมูลอย่างเดียว"}
            </Badge>
          </div>

          {/* พื้นที่ฟอร์มแบบ Single-Screen Lock: หัวเอกสารตรึงบน + ตารางรายการยืดเต็มพื้นที่ + Scrollbar เฉพาะในตาราง */}
          <div className="flex-1 min-h-0 flex flex-col gap-2.5 p-2.5 overflow-hidden">
            <Icm230HeaderCard
              mode={formMode}
              isReadOnly={isReadOnly}
              companies={companies}
              branches={branchesForForm}
              warehouses={warehouses}
              companyCode={companyCode}
              onCompanyChange={(v) => {
                setCompanyCode(v)
                setBranchCode("00")
                setSelectedVehicles([])
                syncHeaderFromSelection([])
                loadWorkshopVehicles(v, "GD3")
              }}
              branchCode={branchCode}
              onBranchChange={(v) => {
                setBranchCode(v)
                const nextTo = defaultToWhsForBranch(v)
                setToWhs(nextTo)
                setDescription(`รับเข้า ${nextTo} จาก ${fromWhs}`)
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
                setPeriod(derivePeriodFromDmy(v))
              }}
              fromWhs={fromWhs}
              toWhs={toWhs}
              onToWhsChange={(v) => {
                clearFieldError("toWhs")
                setToWhs(v)
                setDescription(`รับเข้า ${v} จาก ${fromWhs}`)
              }}
              refDocDisplay={
                selectedVehicles.length > 1
                  ? `หลายใบโอน (${selectedVehicles.length} คัน)`
                  : refDoc
                    ? formatDocNo(refDoc)
                    : ""
              }
              refDate={refDate}
              transferAmount={transferAmount}
              onTransferAmountChange={setTransferAmount}
              description={description}
              onDescriptionChange={setDescription}
              remarks1={remarks1}
              onRemarks1Change={setRemarks1}
              remarks2={remarks2}
              onRemarks2Change={setRemarks2}
              formError={formError}
              errorFields={errorFields}
            />

            <Icm230DetailTable
              mode={formMode}
              isReadOnly={isReadOnly}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              vehicles={displayWorkshopVehicles}
              loadingVehicles={loadingVehicles}
              selectedVehicles={selectedVehicles}
              glEntries={glEntries}
              fromWhs={fromWhs}
              fromWhsName={warehouses.find((w) => w.code === fromWhs)?.name || fromWhs}
              toWhs={toWhs}
              toWhsName={warehouses.find((w) => w.code === toWhs)?.name || toWhs}
              transferAmount={transferAmount}
              onToggleVehicle={handleToggleVehicle}
              onToggleAllVisible={handleToggleAllVisible}
              onOpenVehicleLookup={() => {
                setLookupWhsFilter("GD3")
                loadWorkshopVehicles(companyCode, "GD3")
                setLookupKind("WORKSHOP_VEHICLE")
              }}
              hasItemsError={Boolean(errorFields.items)}
            />
          </div>

          {/* Sticky Footer แถวเดียวของหน้าจอที่ 2 */}
          <div className="shrink-0 px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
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
                  แก้ไขเอกสาร
                </Button>
              )}

              {formMode !== "CREATE" && printDetail && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPrintOpen(true)}
                  className="h-7 px-3 text-xs gap-1.5 font-semibold"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-600" />
                  พิมพ์ใบรับรถ
                </Button>
              )}

              {!isReadOnly && formMode === "EDIT" && canCancelCurrent && currentSummaryForCancel && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelError("")
                    setCancelTarget(currentSummaryForCancel)
                  }}
                  className="h-7 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 gap-1.5 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  ยกเลิกเอกสาร (F21)
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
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
        </>
      )}

      <Icm230LookupModal
        kind={lookupKind}
        onClose={() => setLookupKind(null)}
        companies={companies}
        branches={branchesForList}
        warehouses={warehouses}
        vehicles={workshopVehicles}
        loadingVehicles={loadingVehicles}
        selectedFromWhs={lookupWhsFilter}
        onChangeFromWhsFilter={(whs) => {
          setLookupWhsFilter(whs)
          loadWorkshopVehicles(companyCode, whs)
        }}
        onSelectCode={(k, code) => {
          if (k === "COMPANY") {
            setFilterCompany(code)
            setFilterBranch("ALL")
          } else if (k === "BRANCH") {
            setFilterBranch(code)
          }
        }}
        onSelectVehicle={applySelectedVehicle}
      />

      <Icm230CancelDialog
        target={cancelTarget}
        cancelling={cancelling}
        errorMsg={cancelError}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <Icm230PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        detail={printDetail}
      />
    </div>
  )
}
