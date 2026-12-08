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
  FileSpreadsheet,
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
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  BranchOption,
  ChassisStockItem,
  Icm220Document,
  Icm220GlLine,
  Icm220LineItem,
  LookupOption,
  createEmptyIcm220Line,
  derivePeriodFromDmy,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Icm220FilterBar } from "./Icm220FilterBar"
import { Icm220HeaderCard } from "./Icm220HeaderCard"
import { Icm220DetailTabs, Icm220TabKey } from "./Icm220DetailTabs"
import { Icm220CancelDialog, Icm220ChassisLookupModal } from "./Icm220Modals"
import { Icm220PrintModal } from "./Icm220PrintModal"

const PAGE_SIZE = 10

export default function Icm220WorkshopTransferOutPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")
  const [activeTab, setActiveTab] = useState<Icm220TabKey>("ITEMS")

  // ข้อมูลตั้งต้นจากระบบ
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [allBranches, setAllBranches] = useState<BranchOption[]>([
    { code: "00", company_code: "99", name: "สำนักงานใหญ่" },
  ])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([
    { code: "W00", name: "ระยอง" },
  ])
  const [workshopWarehouses, setWorkshopWarehouses] = useState<LookupOption[]>([
    { code: "GD3", name: "คลังระหว่างโอนอู่ต่อเติม" },
  ])
  const [docCodes, setDocCodes] = useState<LookupOption[]>([
    { code: "221", name: "โอนสินค้าระหว่างคลัง" },
    { code: "222", name: "โอนสินค้าระหว่างคัสซี" },
  ])

  // ตัวกรองหน้าจอที่ 1
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDocCode, setFilterDocCode] = useState("ALL")
  const [filterFromWhs, setFilterFromWhs] = useState("ALL")
  const [filterToWhs, setFilterToWhs] = useState("ALL")
  const [dateFrom, setDateFrom] = useState<string>(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDmy())
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [actionFilter, setActionFilter] = useState<"ALL" | "EDITABLE" | "LOCKED">("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")

  const [documents, setDocuments] = useState<Icm220Document[]>([])
  const [totalQtySum, setTotalQtySum] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [totalTransferSum, setTotalTransferSum] = useState(0)
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState("")
  const [listSuccess, setListSuccess] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIdx, setSelectedRowIdx] = useState(0)

  // สถานะฟอร์มหน้าจอที่ 2
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [docCode, setDocCode] = useState("221")
  const [period, setPeriod] = useState(() => derivePeriodFromDmy(getTodayDmy()))
  const [docNoDisplay, setDocNoDisplay] = useState("")
  const [editingDocNo, setEditingDocNo] = useState(0)
  const [quickJumpDocNo, setQuickJumpDocNo] = useState("")
  const [docDate, setDocDate] = useState(() => getTodayDmy())
  const [fromWhs, setFromWhs] = useState("W00")
  const [toWhs, setToWhs] = useState("GD3")
  const [destWhs, setDestWhs] = useState("")
  const [transferAmount, setTransferAmount] = useState(0)
  const [refDoc, setRefDoc] = useState("")
  const [refDate, setRefDate] = useState("")
  const [remarks1, setRemarks1] = useState("")
  const [remarks2, setRemarks2] = useState("")
  const [description, setDescription] = useState("")
  const [canEditCurrent, setCanEditCurrent] = useState(false)
  const [canCancelCurrent, setCanCancelCurrent] = useState(false)
  const [isPrinted, setIsPrinted] = useState(false)
  const [currentDocForCancel, setCurrentDocForCancel] = useState<Icm220Document | null>(null)

  const [items, setItems] = useState<Icm220LineItem[]>([])
  const [originalEditVehicles, setOriginalEditVehicles] = useState<ChassisStockItem[]>([])
  const [glEntries, setGlEntries] = useState<Icm220GlLine[]>([])
  const [chassisStock, setChassisStock] = useState<ChassisStockItem[]>([])
  const [loadingChassis, setLoadingChassis] = useState(false)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  const [chassisModalIdx, setChassisModalIdx] = useState<number | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Icm220Document | null>(null)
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
    const map = new Map<string, BranchOption>()
    for (const b of allBranches) {
      if (!b.company_code || filterCompany === "ALL" || b.company_code === filterCompany) {
        if (!map.has(b.code)) map.set(b.code, b)
      }
    }
    if (map.size === 0) map.set("00", { code: "00", company_code: "99", name: "สำนักงานใหญ่" })
    return Array.from(map.values())
  }, [allBranches, filterCompany])

  const branchesForForm = useMemo(() => {
    const map = new Map<string, BranchOption>()
    for (const b of allBranches) {
      if (!b.company_code || b.company_code === companyCode) {
        if (!map.has(b.code)) map.set(b.code, b)
      }
    }
    if (map.size === 0) map.set("00", { code: "00", company_code: "99", name: "สำนักงานใหญ่" })
    return Array.from(map.values())
  }, [allBranches, companyCode])

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 180)
    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const res = await fetch("/api/v1/inv/icm220/options")
        if (!res.ok) return
        const d = await res.json()
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches) && d.branches.length > 0) setAllBranches(d.branches)
        if (Array.isArray(d.warehouses) && d.warehouses.length > 0) setWarehouses(d.warehouses)
        if (Array.isArray(d.workshop_warehouses) && d.workshop_warehouses.length > 0) {
          setWorkshopWarehouses(d.workshop_warehouses)
        }
        if (Array.isArray(d.doc_codes) && d.doc_codes.length > 0) setDocCodes(d.doc_codes)
      } catch {
        // ใช้ค่าเริ่มต้นเมื่อเครือข่ายขัดข้องชั่วคราว
      }
    }
    loadOptions()
  }, [])

  useEffect(() => {
    if (screen !== "FORM" || formMode !== "CREATE") return
    let active = true
    const loadNextNo = async () => {
      try {
        const qs = new URLSearchParams({
          company_code: companyCode || "99",
          branch_code: branchCode || "00",
          doc_code: docCode || "221",
        })
        if (docDate.trim()) qs.set("doc_date", docDate.trim())
        const res = await fetch(`/api/v1/inv/icm220/next-doc-no?${qs.toString()}`)
        if (res.ok && active) {
          const d = await res.json()
          setDocNoDisplay(d.next_doc_no || "")
        }
      } catch {
        // คงค่าว่างเมื่อดึงเลขถัดไปไม่ได้
      }
    }
    loadNextNo()
    return () => {
      active = false
    }
  }, [screen, formMode, companyCode, branchCode, docCode, docDate])

  const loadChassisStock = useCallback(async (cmp: string, fwh: string) => {
    setLoadingChassis(true)
    try {
      const qs = new URLSearchParams({
        company_code: cmp || "99",
        from_whs: fwh || "W00",
        limit: "200",
      })
      const res = await fetch(`/api/v1/inv/icm220/lookups/chassis-stock?${qs.toString()}`)
      if (res.ok) {
        const d = await res.json()
        setChassisStock(Array.isArray(d.items) ? d.items : [])
      }
    } catch {
      // ดำเนินการต่อได้ตามปกติ
    } finally {
      setLoadingChassis(false)
    }
  }, [])

  useEffect(() => {
    if (screen === "FORM" && !isReadOnly) {
      loadChassisStock(companyCode, fromWhs)
    }
  }, [screen, isReadOnly, companyCode, fromWhs, loadChassisStock])

  const fetchDocuments = useCallback(
    async (resetPage = true) => {
      setListError("")
      setLoadingList(true)
      try {
        const qs = new URLSearchParams({
          company_code: filterCompany,
          branch_code: filterBranch,
          doc_code: filterDocCode,
          from_whs: filterFromWhs,
          to_whs: filterToWhs,
          status_filter: statusFilter,
          action_filter: actionFilter,
          limit: "500",
        })
        if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
        if (dateTo.trim()) qs.set("date_to", dateTo.trim())
        if (debouncedQuery.trim()) qs.set("q", debouncedQuery.trim())

        const res = await fetch(`/api/v1/inv/icm220?${qs.toString()}`)
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || "ไม่สามารถโหลดรายการเอกสารโอนรถออกจากอู่ต่อเติมได้")
        }
        const d = await res.json()
        const list: Icm220Document[] = Array.isArray(d.items) ? d.items : []
        setDocuments(list)
        setTotalQtySum(Number(d.total_qty) || 0)
        setTotalAmountSum(Number(d.total_amount) || 0)
        setTotalTransferSum(Number(d.total_transfer_amount) || 0)
        if (resetPage) {
          setPage(1)
          setSelectedRowIdx(0)
        }
      } catch (e: unknown) {
        setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      } finally {
        setLoadingList(false)
      }
    },
    [
      filterCompany,
      filterBranch,
      filterDocCode,
      filterFromWhs,
      filterToWhs,
      dateFrom,
      dateTo,
      statusFilter,
      actionFilter,
      debouncedQuery,
    ]
  )

  useEffect(() => {
    fetchDocuments(true)
  }, [fetchDocuments])

  const totalPages = Math.max(1, Math.ceil(documents.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedDocs = useMemo(
    () => documents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [documents, safePage]
  )
  const selectedDoc = pagedDocs[selectedRowIdx] || pagedDocs[0] || null

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const handleOpenCreate = useCallback(() => {
    const today = getTodayDmy()
    const targetBrn = filterBranch === "ALL" ? "00" : filterBranch
    const candWhs = `W${targetBrn}`
    const defFrom = warehouses.some((w) => w.code === candWhs) ? candWhs : warehouses[0]?.code || "W00"
    setFormMode("CREATE")
    setActiveTab("ITEMS")
    setCompanyCode(filterCompany === "ALL" ? "99" : filterCompany)
    setBranchCode(targetBrn)
    setDocCode("221")
    setPeriod(derivePeriodFromDmy(today))
    setDocNoDisplay("")
    setEditingDocNo(0)
    setQuickJumpDocNo("")
    setDocDate(today)
    setFromWhs(defFrom)
    setToWhs("GD3")
    setDestWhs("")
    setTransferAmount(0)
    setRefDoc("")
    setRefDate("")
    setRemarks1("")
    setRemarks2("")
    setDescription("")
    setCanEditCurrent(false)
    setCanCancelCurrent(false)
    setIsPrinted(false)
    setCurrentDocForCancel(null)
    setItems([])
    setOriginalEditVehicles([])
    setGlEntries([])
    setFormError("")
    setErrorFields({})
    setScreen("FORM")
  }, [filterCompany, filterBranch, warehouses])

  const handleOpenDetail = useCallback(
    async (doc: Icm220Document, targetMode: "VIEW" | "EDIT", autoPrint = false) => {
      setListError("")
      try {
        const qs = new URLSearchParams({
          company: doc.company_code || "99",
          branch: doc.branch_code || "00",
        })
        const res = await fetch(
          `/api/v1/inv/icm220/${encodeURIComponent(doc.doc_code)}/${doc.doc_no}?${qs.toString()}`
        )
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || "ไม่สามารถเปิดรายละเอียดเอกสารได้")
        }
        const d = await res.json()
        const h = d.header || d
        const effMode = targetMode === "EDIT" && !h.can_edit ? "VIEW" : targetMode

        setFormMode(effMode)
        setActiveTab("ITEMS")
        setCompanyCode(h.company_code || "99")
        setBranchCode(h.branch_code || "00")
        setDocCode(h.doc_code || "221")
        setPeriod(h.period || derivePeriodFromDmy(h.doc_date_formatted))
        setDocNoDisplay(h.doc_no_formatted || String(h.doc_no).padStart(6, "0"))
        setEditingDocNo(Number(h.doc_no) || 0)
        setQuickJumpDocNo(h.doc_no_formatted || String(h.doc_no))
        setDocDate(h.doc_date_formatted || "")
        setFromWhs(h.from_whs || "W00")
        setToWhs(h.to_whs || "GD3")
        setDestWhs(h.dest_whs || "")
        setTransferAmount(Number(h.transfer_amount) || 0)
        setRefDoc(h.ref_doc || "")
        setRefDate(h.ref_date_formatted || "")
        setRemarks1(h.remarks_1 || "")
        setRemarks2(h.remarks_2 || "")
        setDescription(h.description || "")
        setCanEditCurrent(Boolean(h.can_edit))
        setCanCancelCurrent(Boolean(h.can_cancel))
        setIsPrinted(Boolean(h.is_printed))
        setCurrentDocForCancel(doc)
        const mappedLines: Icm220LineItem[] = (d.items || []).map((ln: Record<string, unknown>, idx: number) => ({
          id: `ln-${h.doc_no}-${idx}`,
          seq_no: Number(ln.seq_no) || (idx + 1) * 10,
          frame_no: String(ln.frame_no || ""),
          engine_no: String(ln.engine_no || ""),
          item_code: String(ln.item_code || ""),
          item_name: String(ln.item_name || ""),
          unit_name: String(ln.unit_name || "คัน"),
          item_type: String(ln.item_type || ""),
          color_code: String(ln.color_code || ""),
          color_name: String(ln.color_name || ""),
          from_whs: String(ln.from_whs || h.from_whs || "W00"),
          to_whs: String(ln.to_whs || h.to_whs || "GD3"),
          qty: Number(ln.qty) || 1,
          qty2: Number(ln.qty2) || 0,
          unit_cost: Number(ln.unit_cost) || 0,
          unit_cost2: Number(ln.unit_cost2) || 0,
          transfer_amount: Number(ln.transfer_amount) || 0,
          description: String(ln.description || ""),
          receipt_doc_no_formatted: String(h.ref_doc || ""),
          receipt_date_formatted: String(h.ref_date_formatted || ""),
        }))
        setItems(mappedLines)
        setOriginalEditVehicles(
          mappedLines.map((ln) => ({
            company_code: h.company_code || "99",
            warehouse: ln.from_whs || h.from_whs || "W00",
            frame_no: ln.frame_no,
            engine_no: ln.engine_no,
            item_code: ln.item_code,
            item_name: ln.item_name,
            unit_name: ln.unit_name || "คัน",
            color_code: ln.color_code,
            color_name: ln.color_name,
            item_type: ln.item_type,
            qty: ln.qty || 1,
            qty2: ln.qty2 || 0,
            unit_cost: ln.unit_cost,
            unit_cost2: ln.unit_cost2,
            reserve_status: "",
            receipt_doc_no_formatted: h.ref_doc || "",
            receipt_date_formatted: h.ref_date_formatted || "",
          }))
        )
        setGlEntries(Array.isArray(d.gl_entries) ? d.gl_entries : [])
        setFormError(
          targetMode === "EDIT" && !h.can_edit
            ? h.lock_reason || "เอกสารนี้ถูกล็อก ไม่สามารถแก้ไขได้"
            : ""
        )
        setErrorFields({})
        setScreen("FORM")
        if (autoPrint) setPrintOpen(true)
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "ไม่สามารถเปิดเอกสารได้"
        setListError(msg)
        setFormError(msg)
      }
    },
    []
  )

  const handleQuickJump = useCallback(async () => {
    const raw = quickJumpDocNo.trim()
    const num = parseInt(raw, 10)
    if (!num) return
    await handleOpenDetail(
      {
        status: "A",
        company_code: companyCode,
        branch_code: branchCode,
        doc_code: docCode,
        doc_no: num,
        doc_no_formatted: String(num).padStart(6, "0"),
        doc_date: 0,
        doc_date_formatted: "",
        frame_no: "",
        engine_no: "",
        item_code: "",
        item_name: "",
        color_code: "",
        color_name: "",
        from_whs: fromWhs,
        from_whs_name: "",
        to_whs: toWhs,
        to_whs_name: "",
        dest_whs: destWhs,
        dest_whs_name: "",
        received_flag: "N",
        form_mode: "1",
        print_flag: "N",
        is_printed: false,
        line_count: 0,
        qty: 0,
        unit_cost: 0,
        total_amount: 0,
        transfer_amount: 0,
        ref_doc: "",
        ref_date: 0,
        ref_date_formatted: "",
        remarks_1: "",
        remarks_2: "",
        description: "",
        is_editable: false,
        is_cancellable: false,
        lock_reason: "",
      },
      "VIEW"
    )
  }, [quickJumpDocNo, companyCode, branchCode, docCode, fromWhs, toWhs, destWhs, handleOpenDetail])

  const displayStockVehicles = useMemo<ChassisStockItem[]>(() => {
    const byFrame = new Map<string, ChassisStockItem>()
    if (formMode === "EDIT") {
      for (const v of originalEditVehicles) {
        const k = v.frame_no.trim().toUpperCase()
        if (k && !byFrame.has(k)) byFrame.set(k, { ...v })
      }
    }
    for (const v of chassisStock) {
      const k = v.frame_no.trim().toUpperCase()
      if (!k) continue
      const existing = byFrame.get(k)
      if (!existing) {
        byFrame.set(k, { ...v })
      } else if (formMode !== "EDIT" || !originalEditVehicles.some((o) => o.frame_no.trim().toUpperCase() === k)) {
        existing.unit_cost = Math.round(((Number(existing.unit_cost) || 0) + (Number(v.unit_cost) || 0)) * 100) / 100
        existing.unit_cost2 = Math.round(((Number(existing.unit_cost2) || 0) + (Number(v.unit_cost2) || 0)) * 100) / 100
      }
    }
    return Array.from(byFrame.values())
  }, [formMode, originalEditVehicles, chassisStock])

  const stockToLines = useCallback(
    (v: ChassisStockItem, startIdx: number): Icm220LineItem[] => {
      const key = v.frame_no.trim().toUpperCase()
      const allMatches = chassisStock.filter((x) => x.frame_no.trim().toUpperCase() === key)
      const sourceRows = allMatches.length > 0 ? allMatches : [v]
      return sourceRows.map((m, i) => ({
        ...createEmptyIcm220Line(startIdx + i + 1, m.warehouse || fromWhs, toWhs),
        id: `ln-${Date.now()}-${startIdx + i}-${m.frame_no}-${m.item_code}`,
        frame_no: m.frame_no,
        engine_no: m.engine_no,
        item_code: m.item_code,
        item_name: m.item_name,
        unit_name: m.unit_name || "คัน",
        item_type: m.item_type || "",
        color_code: m.color_code,
        color_name: m.color_name,
        from_whs: m.warehouse || fromWhs,
        to_whs: toWhs,
        qty: m.qty || 1,
        qty2: m.qty2 || 0,
        unit_cost: m.unit_cost || 0,
        unit_cost2: m.unit_cost2 || 0,
        receipt_doc_no_formatted: m.receipt_doc_no_formatted || "",
        receipt_date_formatted: m.receipt_date_formatted || "",
      }))
    },
    [chassisStock, fromWhs, toWhs]
  )

  const handleToggleVehicle = useCallback(
    (v: ChassisStockItem) => {
      if (isReadOnly) return
      clearFieldError("items")
      const key = v.frame_no.trim().toUpperCase()
      setItems((prev) => {
        const exists = prev.some((it) => it.frame_no.trim().toUpperCase() === key)
        if (exists) {
          return prev
            .filter((it) => it.frame_no.trim().toUpperCase() !== key)
            .map((it, idx) => ({ ...it, seq_no: (idx + 1) * 10 }))
        }
        if (!refDoc && v.receipt_doc_no_formatted) setRefDoc(v.receipt_doc_no_formatted)
        if (!refDate && v.receipt_date_formatted) setRefDate(v.receipt_date_formatted)
        const added = stockToLines(v, prev.length)
        return [...prev, ...added].map((it, idx) => ({ ...it, seq_no: (idx + 1) * 10 }))
      })
    },
    [isReadOnly, clearFieldError, refDoc, refDate, stockToLines]
  )

  const handleToggleAllVisible = useCallback(
    (visible: ChassisStockItem[], checked: boolean) => {
      if (isReadOnly) return
      clearFieldError("items")
      const visKeys = new Set(visible.map((v) => v.frame_no.trim().toUpperCase()))
      setItems((prev) => {
        if (!checked) {
          return prev
            .filter((it) => !visKeys.has(it.frame_no.trim().toUpperCase()))
            .map((it, idx) => ({ ...it, seq_no: (idx + 1) * 10 }))
        }
        const existingSet = new Set(prev.map((it) => it.frame_no.trim().toUpperCase()))
        const next = [...prev]
        for (const v of visible) {
          const k = v.frame_no.trim().toUpperCase()
          if (existingSet.has(k)) continue
          existingSet.add(k)
          next.push(...stockToLines(v, next.length))
        }
        return next.map((it, idx) => ({ ...it, seq_no: (idx + 1) * 10 }))
      })
    },
    [isReadOnly, clearFieldError, stockToLines]
  )

  const applyStockItemToRow = useCallback(
    (idx: number, matched: ChassisStockItem, extras: ChassisStockItem[] = []) => {
      clearFieldError("items")
      setItems((prev) => {
        const updated = prev.map((it, i) =>
          i === idx
            ? {
                ...it,
                frame_no: matched.frame_no,
                engine_no: matched.engine_no,
                item_code: matched.item_code,
                item_name: matched.item_name,
                unit_name: matched.unit_name || "คัน",
                item_type: matched.item_type || "",
                color_code: matched.color_code,
                color_name: matched.color_name,
                from_whs: fromWhs,
                to_whs: toWhs,
                qty: matched.qty || 1,
                qty2: matched.qty2 || 0,
                unit_cost: matched.unit_cost || 0,
                unit_cost2: matched.unit_cost2 || 0,
              }
            : it
        )
        for (const ex of extras) {
          const exists = updated.some(
            (u) => u.frame_no === ex.frame_no && u.item_code === ex.item_code && u.color_code === ex.color_code
          )
          if (!exists) {
            updated.push({
              ...createEmptyIcm220Line(updated.length + 1, fromWhs, toWhs),
              frame_no: ex.frame_no,
              engine_no: ex.engine_no,
              item_code: ex.item_code,
              item_name: ex.item_name,
              unit_name: ex.unit_name || "คัน",
              item_type: ex.item_type || "",
              color_code: ex.color_code,
              color_name: ex.color_name,
              qty: ex.qty || 1,
              qty2: ex.qty2 || 0,
              unit_cost: ex.unit_cost || 0,
              unit_cost2: ex.unit_cost2 || 0,
            })
          }
        }
        return updated
      })
    },
    [clearFieldError, fromWhs, toWhs]
  )

  const handleFrameBlur = useCallback(
    async (idx: number) => {
      const code = (items[idx]?.frame_no || "").trim().toUpperCase()
      if (!code) return
      const localMatches = chassisStock.filter((x) => x.frame_no.toUpperCase() === code)
      if (localMatches.length > 0) {
        applyStockItemToRow(idx, localMatches[0], localMatches.slice(1))
        return
      }
      try {
        const qs = new URLSearchParams({
          company_code: companyCode || "99",
          from_whs: fromWhs || "W00",
          q: code,
          limit: "20",
        })
        const res = await fetch(`/api/v1/inv/icm220/lookups/chassis-stock?${qs.toString()}`)
        if (res.ok) {
          const d = await res.json()
          const exact = (d.items || []).filter(
            (x: ChassisStockItem) => x.frame_no.toUpperCase() === code
          )
          if (exact.length > 0) {
            applyStockItemToRow(idx, exact[0], exact.slice(1))
            return
          }
        }
      } catch {
        // แจ้งเตือนด้านล่างเมื่อตรวจสอบไม่ได้
      }
      setErrorFields((prev) => ({ ...prev, items: true }))
      setFormError(`ไม่พบเลขตัวถัง ${code} ที่มีสต็อกคงเหลือในคลัง ${fromWhs}`)
    },
    [items, chassisStock, companyCode, fromWhs, applyStockItemToRow]
  )

  const handleSaveDocument = useCallback(async () => {
    setFormError("")
    const errs: Record<string, boolean> = {}
    if (!docDate.trim()) errs.docDate = true
    if (!fromWhs.trim()) errs.fromWhs = true
    if (!toWhs.trim()) errs.toWhs = true
    if (!destWhs.trim()) errs.destWhs = true
    if (toWhs.trim() && fromWhs.trim() && toWhs.trim() === fromWhs.trim()) {
      errs.toWhs = true
      errs.fromWhs = true
    }
    if (destWhs.trim() && fromWhs.trim() && destWhs.trim() === fromWhs.trim()) {
      errs.destWhs = true
    }
    const activeLines = items.filter((it) => it.frame_no.trim().length > 0)
    if (activeLines.length === 0) errs.items = true

    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      if (errs.docDate) setFormError("กรุณาระบุวันที่โอนให้ถูกต้อง")
      else if (errs.fromWhs) setFormError("กรุณาเลือกคลังต้นทาง")
      else if (errs.toWhs) setFormError("คลังอู่ต่อเติมไม่ถูกต้องหรือซ้ำกับคลังต้นทาง")
      else if (errs.destWhs) setFormError("กรุณาเลือกสาขาปลายทาง และต้องไม่ซ้ำกับคลังต้นทาง")
      else setFormError("กรุณาระบุรายการรถยนต์ที่จะโอนอย่างน้อย 1 รายการ")
      return
    }

    setSaving(true)
    try {
      const payload = {
        company_code: companyCode,
        branch_code: branchCode,
        doc_code: docCode,
        period: period.trim(),
        doc_date: docDate.trim(),
        from_whs: fromWhs.trim(),
        to_whs: toWhs.trim(),
        dest_whs: destWhs.trim(),
        transfer_amount: Number(transferAmount) || 0,
        ref_doc: refDoc.trim(),
        ref_date: refDate.trim(),
        remarks_1: remarks1.trim(),
        remarks_2: remarks2.trim(),
        description: description.trim(),
        items: activeLines.map((ln) => ({
          frame_no: ln.frame_no.trim(),
          engine_no: ln.engine_no.trim(),
          item_code: ln.item_code.trim(),
          item_name: ln.item_name.trim(),
          color_code: ln.color_code.trim(),
          from_whs: fromWhs.trim(),
          to_whs: toWhs.trim(),
          qty: Number(ln.qty) || 1,
          qty2: Number(ln.qty2) || 0,
          unit_cost: Number(ln.unit_cost) || 0,
          unit_cost2: Number(ln.unit_cost2) || 0,
          transfer_amount: Number(ln.transfer_amount) || Number(transferAmount) || 0,
          ref_doc: refDoc.trim(),
          ref_date: refDate.trim(),
          remarks_1: remarks1.trim(),
          remarks_2: remarks2.trim(),
          description: ln.description.trim() || description.trim(),
        })),
      }

      const isEdit = formMode === "EDIT" && editingDocNo > 0
      const url = isEdit
        ? `/api/v1/inv/icm220/${encodeURIComponent(docCode)}/${editingDocNo}`
        : `/api/v1/inv/icm220`
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || "ไม่สามารถบันทึกเอกสารโอนรถออกจากอู่ต่อเติมได้")
      }
      setListSuccess(data.message || "บันทึกเอกสารเรียบร้อยแล้ว")
      setScreen("LIST")
      await fetchDocuments(!isEdit)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการบันทึกเอกสาร")
    } finally {
      setSaving(false)
    }
  }, [
    docDate,
    fromWhs,
    toWhs,
    destWhs,
    items,
    companyCode,
    branchCode,
    docCode,
    period,
    transferAmount,
    refDoc,
    refDate,
    remarks1,
    remarks2,
    description,
    formMode,
    editingDocNo,
    fetchDocuments,
  ])

  const handleConfirmCancel = useCallback(async () => {
    if (!cancelTarget) return
    setCancelling(true)
    setCancelError("")
    try {
      const qs = new URLSearchParams({
        company: cancelTarget.company_code || "99",
        branch: cancelTarget.branch_code || "00",
      })
      const res = await fetch(
        `/api/v1/inv/icm220/${encodeURIComponent(cancelTarget.doc_code)}/${cancelTarget.doc_no}/cancel?${qs.toString()}`,
        { method: "POST" }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
      }
      setCancelTarget(null)
      setListSuccess(data.message || "ยกเลิกเอกสารเรียบร้อยแล้ว")
      if (screen === "FORM") setScreen("LIST")
      await fetchDocuments(false)
    } catch (e: unknown) {
      setCancelError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    } finally {
      setCancelling(false)
    }
  }, [cancelTarget, screen, fetchDocuments])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "โอนรถออกจากอู่ต่อเติม",
      reportTitle: "รายการบันทึกโอนรถออกจากอู่ต่อเติม",
      params: {
        ช่วงวันที่: `${dateFrom || "-"} ถึง ${dateTo || "-"}`,
        สถานะเอกสาร: statusFilter === "ALL" ? "ทั้งหมด" : statusFilter === "A" ? "ปกติ" : "ยกเลิก",
      },
      headers: [
        "ลำดับ",
        "สถานะ",
        "ประเภทเอกสาร",
        "เลขที่เอกสาร",
        "วันที่โอน",
        "คลังต้นทาง",
        "คลังอู่ต่อเติม",
        "ปลายทาง",
        "เลขตัวถัง",
        "เลขเครื่องยนต์",
        "รุ่นรถ",
        "จำนวน",
        "มูลค่าทุน (บาท)",
        "ค่าต่อเติม (บาท)",
        "หมายเหตุ",
      ],
      rows: documents.map((d, i) => [
        i + 1,
        d.status === "I" ? "ยกเลิก" : "ปกติ",
        d.doc_code === "222" ? "โอนสินค้าระหว่างคัสซี" : "โอนสินค้าระหว่างคลัง",
        formatDocNo(d.doc_no),
        d.doc_date_formatted,
        d.from_whs,
        d.to_whs,
        d.dest_whs || "-",
        d.frame_no,
        d.engine_no || "-",
        d.item_name || d.item_code,
        d.qty,
        d.total_amount,
        d.transfer_amount,
        d.remarks_1 || "-",
      ]),
    })
  }, [documents, dateFrom, dateTo, statusFilter])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (chassisModalIdx !== null || cancelTarget || printOpen) {
        if (e.key === "Escape" || e.key === "F12" || e.key === "F3") {
          e.preventDefault()
          if (chassisModalIdx !== null) setChassisModalIdx(null)
          else if (cancelTarget) setCancelTarget(null)
          else if (printOpen) setPrintOpen(false)
        }
        return
      }
      if (screen === "LIST") {
        if (e.key === "F1") {
          e.preventDefault()
          handleOpenCreate()
        } else if (e.key === "F2" && selectedDoc) {
          e.preventDefault()
          handleOpenDetail(selectedDoc, "VIEW")
        } else if (e.key === "F8" && selectedDoc) {
          e.preventDefault()
          handleOpenDetail(selectedDoc, "VIEW", true)
        } else if (e.key === "F3") {
          e.preventDefault()
          handleExitProgram()
        } else if (e.key === "F4" && selectedDoc && selectedDoc.is_cancellable) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget(selectedDoc)
        } else if (e.key === "F5" && selectedDoc) {
          e.preventDefault()
          handleOpenDetail(selectedDoc, selectedDoc.is_editable ? "EDIT" : "VIEW")
        }
      } else {
        if (e.key === "F12") {
          e.preventDefault()
          setScreen("LIST")
        } else if (e.key === "F3") {
          e.preventDefault()
          handleExitProgram()
        } else if (e.key === "F9" && !isReadOnly) {
          e.preventDefault()
          handleSaveDocument()
        } else if (e.key === "F2") {
          e.preventDefault()
          if (formMode !== "CREATE") {
            setPrintOpen(true)
          } else {
            const emptyIdx = items.findIndex((x) => !x.frame_no.trim())
            setChassisModalIdx(emptyIdx >= 0 ? emptyIdx : 0)
          }
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    screen,
    chassisModalIdx,
    cancelTarget,
    printOpen,
    selectedDoc,
    isReadOnly,
    formMode,
    items,
    handleOpenCreate,
    handleOpenDetail,
    handleExitProgram,
    handleSaveDocument,
  ])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* แถบหัวโปรแกรมสะอาด 100% — ไม่มีปุ่ม Action, ไม่มีรหัสโปรแกรม, ไม่มีภาษาอังกฤษ */}
      <div className="border-b bg-card px-4 py-2 shrink-0 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4 text-blue-600" />
          </div>
          <h1 className="text-sm font-bold text-foreground truncate">บันทึกโอนรถออกจากอู่ต่อเติม</h1>
        </div>
        <div className="text-[11px] text-muted-foreground shrink-0 hidden sm:block">
          ทั้งหมด <span className="font-mono font-bold text-foreground">{documents.length}</span> ฉบับ •{" "}
          <span className="font-mono font-bold text-foreground">{totalQtySum}</span> คัน • มูลค่าทุนรวม{" "}
          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totalAmountSum)}
          </span>{" "}
          บาท
        </div>
      </div>

      {screen === "LIST" ? (
        <>
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
            <Icm220FilterBar
              companies={companies}
              branches={branchesForList}
              warehouses={warehouses}
              workshopWarehouses={workshopWarehouses}
              docCodes={docCodes}
              filterCompany={filterCompany}
              onFilterCompanyChange={setFilterCompany}
              filterBranch={filterBranch}
              onFilterBranchChange={setFilterBranch}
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
                setFilterBranch("00")
                setFilterDocCode("ALL")
                setFilterFromWhs("ALL")
                setFilterToWhs("ALL")
                setDateFrom(getCurrentMonthStartDmy())
                setDateTo(getTodayDmy())
                setStatusFilter("ALL")
                setActionFilter("ALL")
                setSearchQuery("")
                setListError("")
              }}
              listError={listError}
              listSuccess={listSuccess}
              onDismissSuccess={() => setListSuccess("")}
            />

            <div className="flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden">
              <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
                <Table className="w-full text-xs">
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b shadow-xs">
                    <TableRow className="text-[11px]">
                      <TableHead className="w-10 text-center font-bold">#</TableHead>
                      <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                      <TableHead className="w-36 font-bold">ประเภทเอกสาร</TableHead>
                      <TableHead className="w-24 font-bold">เลขที่เอกสาร</TableHead>
                      <TableHead className="w-24 font-bold">วันที่โอน</TableHead>
                      <TableHead className="w-40 font-bold">เส้นทางโอนคลัง</TableHead>
                      <TableHead className="font-bold">เลขตัวถัง / รุ่นรถ</TableHead>
                      <TableHead className="w-16 text-right font-bold">จำนวน</TableHead>
                      <TableHead className="w-28 text-right font-bold">มูลค่าทุน (บาท)</TableHead>
                      <TableHead className="w-28 text-right font-bold">ค่าต่อเติม (บาท)</TableHead>
                      <TableHead className="w-36 text-center font-bold">การจัดการ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingList ? (
                      <TableRow>
                        <TableCell colSpan={11} className="text-center py-10 text-muted-foreground">
                          กำลังโหลดข้อมูล...
                        </TableCell>
                      </TableRow>
                    ) : pagedDocs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="text-center py-10 text-muted-foreground">
                          ไม่พบเอกสารโอนรถออกจากอู่ต่อเติมในช่วงเงื่อนไขที่เลือก
                        </TableCell>
                      </TableRow>
                    ) : (
                      pagedDocs.map((doc, idx) => {
                        const isCancelled = doc.status === "I"
                        const isSelected = idx === selectedRowIdx
                        return (
                          <TableRow
                            key={`${doc.company_code}-${doc.branch_code}-${doc.doc_code}-${doc.doc_no}`}
                            onClick={() => setSelectedRowIdx(idx)}
                            onDoubleClick={() =>
                              handleOpenDetail(doc, doc.is_editable ? "EDIT" : "VIEW")
                            }
                            title="ดับเบิลคลิกเพื่อเปิดดูหรือแก้ไขเอกสาร"
                            className={cn(
                              "cursor-pointer border-b transition-colors",
                              isSelected
                                ? "bg-blue-50/80 dark:bg-blue-950/30"
                                : "hover:bg-muted/40",
                              isCancelled && "opacity-75"
                            )}
                          >
                            <TableCell className="text-center font-mono text-muted-foreground">
                              {(safePage - 1) * PAGE_SIZE + idx + 1}
                            </TableCell>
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
                            <TableCell>
                              {doc.doc_code === "222" ? "โอนสินค้าระหว่างคัสซี" : "โอนสินค้าระหว่างคลัง"}
                            </TableCell>
                            <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                              {formatDocNo(doc.doc_no)}
                            </TableCell>
                            <TableCell className="font-mono">{doc.doc_date_formatted}</TableCell>
                            <TableCell className="font-mono text-[11px]">
                              <span>{doc.from_whs}</span>
                              <span className="mx-1 text-muted-foreground">→</span>
                              <span className="font-bold text-amber-700 dark:text-amber-400">{doc.to_whs}</span>
                              {doc.dest_whs && (
                                <>
                                  <span className="mx-1 text-muted-foreground">→</span>
                                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                    {doc.dest_whs}
                                  </span>
                                </>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="font-mono font-semibold">{doc.frame_no || "-"}</div>
                              <div className="text-[11px] text-muted-foreground truncate max-w-[260px]">
                                {doc.item_name || doc.item_code}
                                {doc.line_count > 1 ? ` (+${doc.line_count - 1} รายการ)` : ""}
                              </div>
                            </TableCell>
                            <TableCell className="text-right font-mono">{doc.qty}</TableCell>
                            <TableCell className="text-right font-mono font-semibold">
                              {formatCurrency(doc.total_amount)}
                            </TableCell>
                            <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(doc.transfer_amount)}
                            </TableCell>
                            <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-center gap-1">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    handleOpenDetail(doc, doc.is_editable ? "EDIT" : "VIEW")
                                  }
                                  className={cn(
                                    "h-6 px-2 text-[11px] gap-1",
                                    doc.is_editable
                                      ? "border-blue-300 text-blue-700 hover:bg-blue-50"
                                      : "border-slate-300 text-slate-600 hover:bg-slate-50"
                                  )}
                                >
                                  {doc.is_editable ? (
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
                                  onClick={() => handleOpenDetail(doc, "VIEW", true)}
                                  className="h-6 w-7 p-0 text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </Button>
                                {doc.is_cancellable && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    title="ยกเลิกเอกสาร"
                                    onClick={() => {
                                      setCancelError("")
                                      setCancelTarget(doc)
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
              <div className="shrink-0 px-4 py-1.5 border-t bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between text-xs">
                <div className="text-muted-foreground">
                  ทั้งหมด <span className="font-semibold text-foreground">{documents.length}</span> ฉบับ (หน้าละ{" "}
                  {PAGE_SIZE} แถว) · ค่าต่อเติมรวม{" "}
                  <span className="font-mono font-bold text-foreground">{formatCurrency(totalTransferSum)}</span> บาท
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
            </div>
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวของหน้าจอที่ 1 */}
          <div className="shrink-0 px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                onClick={handleOpenCreate}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มเอกสาร (F1)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedDoc || !selectedDoc.is_editable}
                onClick={() => selectedDoc && handleOpenDetail(selectedDoc, "EDIT")}
                className="h-7 px-3 text-xs gap-1.5 shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                แก้ไข (F5)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedDoc}
                onClick={() => selectedDoc && handleOpenDetail(selectedDoc, "VIEW")}
                className="h-7 px-3 text-xs gap-1.5 shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                ดูข้อมูล (F2)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedDoc}
                onClick={() => selectedDoc && handleOpenDetail(selectedDoc, "VIEW", true)}
                className="h-7 px-3 text-xs gap-1.5 shrink-0"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-600" />
                พิมพ์ (F8)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedDoc || !selectedDoc.is_cancellable}
                onClick={() => {
                  if (selectedDoc) {
                    setCancelError("")
                    setCancelTarget(selectedDoc)
                  }
                }}
                className="h-7 px-3 text-xs text-destructive border-destructive/30 hover:bg-destructive/10 gap-1.5 shrink-0"
              >
                <XCircle className="w-3.5 h-3.5" />
                ยกเลิก (F4)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                className="h-7 px-3 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50 gap-1.5 shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                ส่งออก Excel
              </Button>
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
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
            <div className="shrink-0 rounded-md border bg-card px-4 py-1.5 shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {formMode === "CREATE"
                    ? "สร้างใบโอนรถออกจากอู่ต่อเติม"
                    : formMode === "EDIT"
                    ? `แก้ไขใบโอนรถออกจากอู่ต่อเติม เลขที่ ${formatDocNo(editingDocNo)}`
                    : `แสดงรายละเอียดใบโอนรถออกจากอู่ต่อเติม เลขที่ ${formatDocNo(editingDocNo)}`}
                </span>
              </div>
              <Badge variant={formMode === "VIEW" ? "secondary" : "default"} className="text-[11px]">
                {formMode === "CREATE"
                  ? "สร้างเอกสารใหม่"
                  : formMode === "EDIT"
                  ? "กำลังแก้ไขข้อมูล"
                  : "ดูข้อมูลอย่างเดียว"}
              </Badge>
            </div>

            <Icm220HeaderCard
              mode={formMode}
              isReadOnly={isReadOnly}
              companies={companies}
              branches={branchesForForm}
              warehouses={warehouses}
              workshopWarehouses={workshopWarehouses}
              docCodes={docCodes}
              companyCode={companyCode}
              onCompanyChange={(v) => {
                setCompanyCode(v)
                setFormError("")
              }}
              branchCode={branchCode}
              onBranchChange={(v) => {
                setBranchCode(v)
                setFormError("")
              }}
              docCode={docCode}
              onDocCodeChange={setDocCode}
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
              onFromWhsChange={(v) => {
                clearFieldError("fromWhs")
                setFromWhs(v)
                setItems([])
              }}
              toWhs={toWhs}
              onToWhsChange={(v) => {
                clearFieldError("toWhs")
                setToWhs(v)
              }}
              destWhs={destWhs}
              onDestWhsChange={(v) => {
                clearFieldError("destWhs")
                setDestWhs(v)
              }}
              transferAmount={transferAmount}
              onTransferAmountChange={setTransferAmount}
              refDoc={refDoc}
              onRefDocChange={setRefDoc}
              refDate={refDate}
              onRefDateChange={setRefDate}
              remarks1={remarks1}
              onRemarks1Change={setRemarks1}
              remarks2={remarks2}
              onRemarks2Change={setRemarks2}
              description={description}
              onDescriptionChange={setDescription}
              quickJumpDocNo={quickJumpDocNo}
              onQuickJumpDocNoChange={setQuickJumpDocNo}
              onQuickJumpSubmit={handleQuickJump}
              formError={formError}
              errorFields={errorFields}
            />

            <Icm220DetailTabs
              mode={formMode}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              isReadOnly={isReadOnly}
              stockVehicles={displayStockVehicles}
              loadingStock={loadingChassis}
              selectedItems={items}
              onToggleVehicle={handleToggleVehicle}
              onToggleAllVisible={handleToggleAllVisible}
              onOpenStockLookup={() => setChassisModalIdx(0)}
              glEntries={glEntries}
              fromWhs={fromWhs}
              fromWhsName={warehouses.find((w) => w.code === fromWhs)?.name || fromWhs}
              toWhs={toWhs}
              destWhs={destWhs}
              destWhsName={warehouses.find((w) => w.code === destWhs)?.name || destWhs}
              headerTransferAmount={transferAmount}
              hasItemsError={Boolean(errorFields.items)}
            />
          </div>

          <div className="shrink-0 px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
            <div className="flex items-center gap-2 shrink-0">
              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSaveDocument}
                  className="h-7 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5 shrink-0"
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
                  className="h-7 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5 shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  แก้ไขเอกสาร
                </Button>
              )}
              {formMode !== "CREATE" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPrintOpen(true)}
                  className="h-7 px-3 text-xs gap-1.5 font-semibold shrink-0"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-600" />
                  พิมพ์เอกสาร (F2)
                </Button>
              )}
              {!isReadOnly && formMode === "EDIT" && canCancelCurrent && currentDocForCancel && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelError("")
                    setCancelTarget(currentDocForCancel)
                  }}
                  className="h-7 px-3 text-xs text-destructive border-destructive/30 hover:bg-destructive/10 gap-1.5 font-semibold shrink-0"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  ยกเลิกเอกสาร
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

      <Icm220ChassisLookupModal
        open={chassisModalIdx !== null}
        onClose={() => setChassisModalIdx(null)}
        fromWhs={fromWhs}
        chassisStock={chassisStock}
        loading={loadingChassis}
        onSelectChassis={(chosen) => {
          const key = chosen.frame_no.trim().toUpperCase()
          const already = items.some((it) => it.frame_no.trim().toUpperCase() === key)
          if (!already) handleToggleVehicle(chosen)
          setChassisModalIdx(null)
        }}
      />

      <Icm220CancelDialog
        target={cancelTarget}
        cancelling={cancelling}
        errorMsg={cancelError}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <Icm220PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        companyCode={companyCode}
        companyName={companies.find((c) => c.code === companyCode)?.name || ""}
        branchCode={branchCode}
        branchName={branchesForForm.find((b) => b.code === branchCode)?.name || ""}
        docCode={docCode}
        docNo={editingDocNo || docNoDisplay}
        docDate={docDate}
        fromWhs={fromWhs}
        fromWhsName={warehouses.find((w) => w.code === fromWhs)?.name || fromWhs}
        toWhs={toWhs}
        toWhsName={workshopWarehouses.find((w) => w.code === toWhs)?.name || toWhs}
        destWhs={destWhs}
        destWhsName={warehouses.find((w) => w.code === destWhs)?.name || destWhs}
        transferAmount={transferAmount}
        refDoc={refDoc}
        refDate={refDate}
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
