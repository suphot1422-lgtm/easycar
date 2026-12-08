"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FileSpreadsheet,
  Plus,
  Printer,
  RefreshCw,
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
  Icm250DocumentRecord,
  Icm250GlEntry,
  Icm250LineForm,
  Icm250PrintData,
  LookupOption,
  StockVehicleLookupItem,
  branchToFromWhs,
  createEmptyIcm250Line,
  derivePeriodFromDmy,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Icm250FilterBar } from "./Icm250FilterBar"
import { Icm250HeaderCard } from "./Icm250HeaderCard"
import { Icm250DetailTable } from "./Icm250DetailTable"
import { Icm250CancelDialog, Icm250LookupKind, Icm250LookupModal } from "./Icm250Modals"
import { Icm250PrintModal } from "./Icm250PrintModal"

const PAGE_SIZE = 10

export default function Icm250BranchTransferOutPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")

  // รหัสพื้นฐาน
  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [allBranches, setAllBranches] = useState<LookupOption[]>([{ code: "00", company_code: "99", name: "สำนักงานใหญ่" }])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [colors, setColors] = useState<LookupOption[]>([])
  const [stockVehicles, setStockVehicles] = useState<StockVehicleLookupItem[]>([])
  const [loadingStock, setLoadingStock] = useState(false)
  const stockAbortRef = useRef<AbortController | null>(null)

  // ตัวกรองหน้ารายการ
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDestBranch, setFilterDestBranch] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("221")
  const [dateFrom, setDateFrom] = useState<string>(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDmy())
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [actionFilter, setActionFilter] = useState<"ALL" | "EDITABLE" | "LOCKED">("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  // ข้อมูลตารางรายการ
  const [documents, setDocuments] = useState<Icm250DocumentRecord[]>([])
  const [totalQtySum, setTotalQtySum] = useState(0)
  const [totalCostSum, setTotalCostSum] = useState(0)
  const [totalFreightSum, setTotalFreightSum] = useState(0)
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState("")
  const [listSuccess, setListSuccess] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIdx, setSelectedRowIdx] = useState(0)

  // สถานะหน้าฟอร์ม
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [docCode, setDocCode] = useState("221")
  const [period, setPeriod] = useState(() => derivePeriodFromDmy(getTodayDmy()))
  const [docDate, setDocDate] = useState(() => getTodayDmy())
  const [docNoDisplay, setDocNoDisplay] = useState("(รันอัตโนมัติ)")
  const [editingDocNo, setEditingDocNo] = useState<number | null>(null)
  const [destBranch, setDestBranch] = useState("")
  const [freightAmount, setFreightAmount] = useState(0)
  const [freightEditedManually, setFreightEditedManually] = useState(false)
  const [description, setDescription] = useState("")
  const [descEditedManually, setDescEditedManually] = useState(false)
  const [remarks1, setRemarks1] = useState("")
  const [remarks2, setRemarks2] = useState("")
  const [items, setItems] = useState<Icm250LineForm[]>([])
  const [originalEditVehicles, setOriginalEditVehicles] = useState<StockVehicleLookupItem[]>([])
  const [glEntries, setGlEntries] = useState<Icm250GlEntry[]>([])
  const [isEditableCurrent, setIsEditableCurrent] = useState(false)
  const [isCancellableCurrent, setIsCancellableCurrent] = useState(false)
  const [currentRecForCancel, setCurrentRecForCancel] = useState<Icm250DocumentRecord | null>(null)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  // Modals
  const [lookupKind, setLookupKind] = useState<Icm250LookupKind>(null)
  const [lineTargetIdx, setLineTargetIdx] = useState<number | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Icm250DocumentRecord | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState("")
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<Icm250PrintData | null>(null)

  const isReadOnly = formMode === "VIEW"
  const [formFromWhs, setFormFromWhs] = useState("W00")
  const formFromWhsName = warehouses.find((w) => w.code === formFromWhs)?.name || formFromWhs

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
    return allBranches.filter((b) => filterCompany === "ALL" || !b.company_code || b.company_code === filterCompany)
  }, [allBranches, filterCompany])

  const branchesForForm = useMemo(() => {
    return allBranches.filter((b) => !b.company_code || b.company_code === companyCode)
  }, [allBranches, companyCode])

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const res = await fetch("/api/v1/inv/icm250/options?company_code=99")
        if (!res.ok) return
        const d = await res.json()
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.all_branches) && d.all_branches.length > 0) setAllBranches(d.all_branches)
        if (Array.isArray(d.warehouses)) setWarehouses(d.warehouses)
        if (Array.isArray(d.colors)) setColors(d.colors)
      } catch {
        // ใช้ค่าเริ่มต้น
      }
    }
    loadOptions()
  }, [])

  const fetchDocuments = useCallback(
    async (resetPage = true) => {
      setListError("")
      setLoadingList(true)
      try {
        const qs = new URLSearchParams({
          company_code: filterCompany,
          branch_code: filterBranch,
          doc_code: filterDocCode,
          dest_branch: filterDestBranch,
          status: statusFilter,
          action_mode: actionFilter,
          limit: "500",
        })
        if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
        if (dateTo.trim()) qs.set("date_to", dateTo.trim())
        if (searchQuery.trim()) qs.set("search", searchQuery.trim())

        const res = await fetch(`/api/v1/inv/icm250?${qs.toString()}`)
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || "ไม่สามารถโหลดรายการโอนออกสินค้าระหว่างสาขาได้")
        }
        const data = await res.json()
        const list: Icm250DocumentRecord[] = Array.isArray(data.items) ? data.items : []
        setDocuments(list)
        setTotalQtySum(Number(data.total_qty) || 0)
        setTotalCostSum(Number(data.total_amount) || 0)
        setTotalFreightSum(Number(data.total_freight) || 0)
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
    [filterCompany, filterBranch, filterDocCode, filterDestBranch, statusFilter, actionFilter, dateFrom, dateTo, searchQuery]
  )

  useEffect(() => {
    const t = setTimeout(() => {
      fetchDocuments(true)
    }, 180)
    return () => clearTimeout(t)
  }, [fetchDocuments])


  const loadStockVehicles = useCallback(async (cmp: string, brn: string, dest: string, fwh = "", search = "") => {
    stockAbortRef.current?.abort()
    const controller = new AbortController()
    stockAbortRef.current = controller
    setLoadingStock(true)
    try {
      const qs = new URLSearchParams({
        company_code: cmp || "99",
        branch_code: brn || "00",
        dest_branch: dest || "",
        from_whs: fwh || branchToFromWhs(brn || "00"),
        limit: "500",
      })
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`/api/v1/inv/icm250/lookups/stock-vehicles?${qs.toString()}`, {
        signal: controller.signal,
      })
      if (res.ok) {
        const list = await res.json()
        setStockVehicles(Array.isArray(list) ? list : [])
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return
    } finally {
      if (stockAbortRef.current === controller) {
        setLoadingStock(false)
      }
    }
  }, [])

  const handleSearchStock = useCallback(
    (q: string) => {
      loadStockVehicles(companyCode, branchCode, destBranch, formFromWhs, q)
    },
    [companyCode, branchCode, destBranch, formFromWhs, loadStockVehicles]
  )

  useEffect(() => {
    if (screen === "FORM" && !isReadOnly) {
      loadStockVehicles(companyCode, branchCode, destBranch, formFromWhs)
    }
  }, [screen, isReadOnly, companyCode, branchCode, destBranch, formFromWhs, loadStockVehicles])

  useEffect(() => {
    if (!descEditedManually && formMode === "CREATE") {
      setDescription(destBranch ? `Trans. ${formFromWhs} To ${destBranch}` : "")
    }
  }, [destBranch, formFromWhs, descEditedManually, formMode])

  const totalPages = Math.max(1, Math.ceil(documents.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedDocs = useMemo(
    () => documents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [documents, safePage]
  )
  const activeSelectedDoc = pagedDocs[selectedRowIdx] || pagedDocs[0] || null

  const formTotals = useMemo(() => {
    const qty = items.reduce((s, it) => s + (it.frame_no.trim() ? Number(it.qty) || 1 : 0), 0)
    const cost = items.reduce((s, it) => s + (it.frame_no.trim() ? Number(it.unit_cost) || 0 : 0), 0)
    return { qty, cost: Math.round(cost * 100) / 100 }
  }, [items])

  const displayStockVehicles = useMemo<StockVehicleLookupItem[]>(() => {
    const byFrame = new Map<string, StockVehicleLookupItem>()
    if (formMode === "EDIT") {
      for (const v of originalEditVehicles) {
        const k = v.frame_no.trim().toUpperCase()
        if (k && !byFrame.has(k)) byFrame.set(k, v)
      }
    }
    for (const v of stockVehicles) {
      const k = v.frame_no.trim().toUpperCase()
      if (!k) continue
      const existing = byFrame.get(k)
      if (!existing) {
        byFrame.set(k, { ...v })
      } else if (formMode !== "EDIT" || !originalEditVehicles.some((o) => o.frame_no.trim().toUpperCase() === k)) {
        existing.unit_cost = Math.round((existing.unit_cost + (Number(v.unit_cost) || 0)) * 100) / 100
      }
    }
    return Array.from(byFrame.values())
  }, [formMode, originalEditVehicles, stockVehicles])

  useEffect(() => {
    if (isReadOnly || freightEditedManually) return
    const selectedKeys = new Set(items.map((it) => it.frame_no.trim().toUpperCase()).filter(Boolean))
    if (selectedKeys.size === 0) {
      setFreightAmount(0)
      return
    }
    const freightMap = new Map<string, number>()
    for (const v of displayStockVehicles) {
      freightMap.set(v.frame_no.trim().toUpperCase(), Number(v.freight_amount) || 0)
    }
    const sumFreight = Array.from(selectedKeys).reduce((s, k) => s + (freightMap.get(k) || 0), 0)
    setFreightAmount(Math.round(sumFreight * 100) / 100)
  }, [items, displayStockVehicles, isReadOnly, freightEditedManually])

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const handleOpenCreate = useCallback(() => {
    const today = getTodayDmy()
    const cmp = filterCompany === "ALL" ? "99" : filterCompany
    const brn = filterBranch === "ALL" ? "00" : filterBranch
    setFormMode("CREATE")
    setCompanyCode(cmp)
    setBranchCode(brn)
    setFormFromWhs(branchToFromWhs(brn))
    setDocCode("221")
    setDocDate(today)
    setPeriod(derivePeriodFromDmy(today))
    setDocNoDisplay("(รันอัตโนมัติ)")
    setEditingDocNo(null)
    setDestBranch("")
    setFreightAmount(0)
    setFreightEditedManually(false)
    setDescription("")
    setDescEditedManually(false)
    setRemarks1("")
    setRemarks2("")
    setItems([])
    setOriginalEditVehicles([])
    setGlEntries([])
    setIsEditableCurrent(false)
    setIsCancellableCurrent(false)
    setCurrentRecForCancel(null)
    setFormError("")
    setErrorFields({})
    setScreen("FORM")
  }, [filterCompany, filterBranch])

  const handleOpenDetail = useCallback(
    async (rec: Icm250DocumentRecord, targetMode: "VIEW" | "EDIT", autoPrint = false) => {
      setListError("")
      try {
        const qs = new URLSearchParams({
          company_code: rec.company_code || "99",
          branch_code: rec.branch_code || "00",
        })
        const res = await fetch(
          `/api/v1/inv/icm250/${encodeURIComponent(rec.doc_code || "221")}/${rec.doc_no}?${qs.toString()}`
        )
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || "ไม่สามารถโหลดรายละเอียดเอกสารได้")
        }
        const d = await res.json()
        const effectiveMode = targetMode === "EDIT" && !d.is_editable ? "VIEW" : targetMode
        setFormMode(effectiveMode)
        setCompanyCode(d.company_code || "99")
        setBranchCode(d.branch_code || "00")
        setFormFromWhs(d.from_whs || branchToFromWhs(d.branch_code || "00"))
        setDocCode(d.doc_code || "221")
        setPeriod(d.period || derivePeriodFromDmy(d.doc_date_formatted))
        setDocDate(d.doc_date_formatted || getTodayDmy())
        setDocNoDisplay(formatDocNo(d.doc_no))
        setEditingDocNo(Number(d.doc_no))
        setDestBranch(d.dest_branch || "")
        setFreightAmount(Number(d.total_freight_amount) || 0)
        setFreightEditedManually(true)
        setDescription(d.description || "")
        setDescEditedManually(true)
        setRemarks1(d.remarks_1 || "")
        setRemarks2(d.remarks_2 || "")
        const mappedItems: Icm250LineForm[] = (d.items || []).map((ln: Record<string, unknown>, i: number) => ({
          id: `ln-${d.doc_no}-${i}`,
          seq_no: Number(ln.seq_no) || (i + 1) * 10,
          frame_no: String(ln.frame_no || ""),
          engine_no: String(ln.engine_no || ""),
          item_code: String(ln.item_code || ""),
          item_name: String(ln.item_name || ""),
          unit_name: String(ln.unit_name || "คัน"),
          color_code: String(ln.color_code || ""),
          color_name: String(ln.color_name || ""),
          from_whs: String(ln.from_whs || d.from_whs || "W00"),
          to_whs: String(ln.to_whs || "GD2"),
          dest_branch: String(ln.dest_branch || d.dest_branch || ""),
          qty: Number(ln.qty) || 1,
          unit_cost: Number(ln.unit_cost) || 0,
          freight_amount: Number(ln.freight_amount) || 0,
          description: String(ln.description || ""),
          remarks_1: String(ln.remarks_1 || ""),
          remarks_2: String(ln.remarks_2 || ""),
          ref_po_no_formatted: String(ln.ref_po_no_formatted || ""),
          ref_po_date_formatted: String(ln.ref_po_date_formatted || ""),
        }))
        setItems(mappedItems)
        setOriginalEditVehicles(
          mappedItems.map((it) => ({
            company_code: d.company_code || "99",
            from_whs: it.from_whs || d.from_whs || "W00",
            frame_no: it.frame_no,
            engine_no: it.engine_no,
            in_biksty: true,
            item_code: it.item_code,
            item_name: it.item_name,
            unit_name: it.unit_name || "คัน",
            itc_code: "",
            color_code: it.color_code,
            color_name: it.color_name,
            qty1: it.qty || 1,
            qty2: 0,
            cost1: it.unit_cost,
            cost2: 0,
            unit_cost: it.unit_cost,
            freight_amount: it.freight_amount || 0,
            ref_po_no_formatted: it.ref_po_no_formatted || "",
            ref_po_date_formatted: it.ref_po_date_formatted || "",
            is_approved_order: false,
            in_transit_gd2: false,
          }))
        )
        setGlEntries(Array.isArray(d.gl_entries) ? d.gl_entries : [])
        setIsEditableCurrent(Boolean(d.is_editable))
        setIsCancellableCurrent(Boolean(d.is_cancellable))
        setCurrentRecForCancel(rec)
        setPrintData(d as Icm250PrintData)
        setFormError(targetMode === "EDIT" && !d.is_editable ? d.lock_reason || "เอกสารนี้ไม่สามารถแก้ไขได้" : "")
        setErrorFields({})
        setScreen("FORM")
        if (autoPrint) setPrintOpen(true)
      } catch (e: unknown) {
        setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการเปิดเอกสาร")
      }
    },
    []
  )

  const handleOpenPrintPreview = useCallback(
    async (rec: Icm250DocumentRecord) => {
      try {
        const qs = new URLSearchParams({
          company_code: rec.company_code || "99",
          branch_code: rec.branch_code || "00",
        })
        const res = await fetch(
          `/api/v1/inv/icm250/${encodeURIComponent(rec.doc_code || "221")}/${rec.doc_no}?${qs.toString()}`
        )
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || "ไม่สามารถโหลดข้อมูลสำหรับพิมพ์ได้")
        }
        const d = await res.json()
        setPrintData(d as Icm250PrintData)
        setPrintOpen(true)
      } catch (e: unknown) {
        setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการเปิดพิมพ์เอกสาร")
      }
    },
    []
  )


  const vehicleToLine = useCallback(
    (v: StockVehicleLookupItem, seqNo: number): Icm250LineForm => ({
      ...createEmptyIcm250Line(seqNo, v.from_whs || formFromWhs, destBranch),
      id: `ln-${Date.now()}-${seqNo}-${v.frame_no}`,
      seq_no: seqNo,
      frame_no: v.frame_no,
      engine_no: v.engine_no,
      item_code: v.item_code,
      item_name: v.item_name,
      unit_name: v.unit_name || "คัน",
      color_code: v.color_code,
      color_name: v.color_name,
      qty: v.qty1 || 1,
      unit_cost: Math.round((Number(v.unit_cost) || 0) * 100) / 100,
      freight_amount: Number(v.freight_amount) || 0,
      ref_po_no_formatted: v.ref_po_no_formatted || "",
      ref_po_date_formatted: v.ref_po_date_formatted || "",
    }),
    [formFromWhs, destBranch]
  )

  const handleToggleVehicle = useCallback(
    (v: StockVehicleLookupItem) => {
      if (isReadOnly) return
      clearFieldError("items")
      const key = v.frame_no.trim().toUpperCase()
      setItems((prev) => {
        const exists = prev.some((it) => it.frame_no.trim().toUpperCase() === key)
        const next = exists
          ? prev.filter((it) => it.frame_no.trim().toUpperCase() !== key)
          : [...prev, vehicleToLine(v, (prev.length + 1) * 10)]
        return next.map((it, idx) => ({ ...it, seq_no: (idx + 1) * 10 }))
      })
    },
    [isReadOnly, clearFieldError, vehicleToLine]
  )

  const handleToggleAllVisible = useCallback(
    (visible: StockVehicleLookupItem[], checked: boolean) => {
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
        const additions = visible
          .filter((v) => !existingSet.has(v.frame_no.trim().toUpperCase()))
          .map((v, i) => vehicleToLine(v, (prev.length + i + 1) * 10))
        return [...prev, ...additions].map((it, idx) => ({ ...it, seq_no: (idx + 1) * 10 }))
      })
    },
    [isReadOnly, clearFieldError, vehicleToLine]
  )

  const handleSaveDocument = useCallback(async () => {
    if (saving || isReadOnly) return
    setFormError("")
    setErrorFields({})

    const errs: Record<string, boolean> = {}
    if (!docDate.trim()) {
      errs.docDate = true
      setErrorFields(errs)
      setFormError("กรุณาระบุวันที่เอกสาร")
      return
    }
    if (!formFromWhs.trim()) {
      errs.fromWhs = true
      setErrorFields(errs)
      setFormError("กรุณาระบุคลังต้นทาง")
      return
    }
    if (!destBranch.trim()) {
      errs.destBranch = true
      setErrorFields(errs)
      setFormError("กรุณาระบุคลัง/สาขาปลายทาง")
      return
    }
    if (destBranch.trim() === formFromWhs) {
      errs.destBranch = true
      setErrorFields(errs)
      setFormError(`คลังปลายทาง (${destBranch}) ต้องไม่ซ้ำกับคลังต้นทาง (${formFromWhs})`)
      return
    }
    const validLines = items.filter((it) => it.frame_no.trim().length > 0)
    if (validLines.length === 0) {
      errs.items = true
      setErrorFields(errs)
      setFormError("กรุณาระบุรายการสินค้า/รถยนต์ที่จะโอนออกอย่างน้อย 1 รายการ")
      return
    }
    for (const ln of validLines) {
      if (!ln.color_code.trim()) {
        errs.items = true
        setErrorFields(errs)
        setFormError(`กรุณาระบุรหัสสีสำหรับเลขคัสซี ${ln.frame_no}`)
        return
      }
    }

    setSaving(true)
    try {
      const payload = {
        company_code: companyCode,
        branch_code: branchCode,
        doc_code: docCode || "221",
        period: period.trim(),
        doc_date: docDate.trim(),
        dest_branch: destBranch.trim(),
        from_whs: formFromWhs,
        to_whs: "GD2",
        freight_amount: Number(freightAmount) || 0,
        description: description.trim(),
        remarks_1: remarks1.trim(),
        remarks_2: remarks2.trim(),
        items: validLines.map((ln) => ({
          frame_no: ln.frame_no.trim().toUpperCase(),
          engine_no: ln.engine_no.trim().toUpperCase(),
          item_code: ln.item_code.trim(),
          item_name: ln.item_name.trim(),
          color_code: ln.color_code.trim().toUpperCase(),
          from_whs: formFromWhs,
          to_whs: "GD2",
          dest_branch: destBranch.trim(),
          qty: Number(ln.qty) || 1,
          unit_cost: Number(ln.unit_cost) || 0,
          freight_amount: Number(freightAmount) || 0,
          description: description.trim(),
          remarks_1: remarks1.trim(),
          remarks_2: remarks2.trim(),
        })),
      }

      const isEdit = formMode === "EDIT" && editingDocNo !== null
      const url = isEdit
        ? `/api/v1/inv/icm250/${encodeURIComponent(docCode)}/${editingDocNo}`
        : "/api/v1/inv/icm250"
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || "ไม่สามารถบันทึกเอกสารได้")
      }

      const savedDocNo = Number(data.doc_no)
      setListSuccess(data.message || `บันทึกใบโอนออกเลขที่ ${formatDocNo(savedDocNo)} เรียบร้อยแล้ว`)
      await fetchDocuments(false)
      setScreen("LIST")

      // เปิดหน้าต่างพิมพ์ใบโอนย้ายสินค้าอัตโนมัติหลังบันทึกตามขั้นตอนมาตรฐาน
      if (savedDocNo > 0) {
        const detailRes = await fetch(
          `/api/v1/inv/icm250/${encodeURIComponent(docCode)}/${savedDocNo}?company_code=${companyCode}&branch_code=${branchCode}`
        )
        if (detailRes.ok) {
          const detailData = await detailRes.json()
          setPrintData(detailData as Icm250PrintData)
          setPrintOpen(true)
        }
      }
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการบันทึกเอกสาร")
    } finally {
      setSaving(false)
    }
  }, [
    saving, isReadOnly, docDate, destBranch, formFromWhs, items, companyCode,
    branchCode, docCode, period, freightAmount, description, remarks1, remarks2,
    formMode, editingDocNo, fetchDocuments,
  ])

  const handleConfirmCancel = useCallback(async () => {
    if (!cancelTarget || cancelling) return
    setCancelling(true)
    setCancelError("")
    try {
      const qs = new URLSearchParams({
        company_code: cancelTarget.company_code || "99",
        branch_code: cancelTarget.branch_code || "00",
      })
      const res = await fetch(
        `/api/v1/inv/icm250/${encodeURIComponent(cancelTarget.doc_code || "221")}/${cancelTarget.doc_no}/cancel?${qs.toString()}`,
        { method: "POST" }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
      }
      setCancelTarget(null)
      setListSuccess(data.message || `ยกเลิกใบโอนออกเลขที่ ${formatDocNo(cancelTarget.doc_no)} เรียบร้อยแล้ว`)
      await fetchDocuments(false)
      if (screen === "FORM") setScreen("LIST")
    } catch (e: unknown) {
      setCancelError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    } finally {
      setCancelling(false)
    }
  }, [cancelTarget, cancelling, fetchDocuments, screen])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "TRANSFER_OUT",
      reportTitle: "รายงานการโอนออกสินค้าระหว่างสาขา",
      params: {
        บริษัท: filterCompany,
        สาขาต้นทาง: filterBranch,
        ช่วงวันที่: `${dateFrom || "-"} ถึง ${dateTo || "-"}`,
      },
      headers: ["ลำดับ", "สถานะ", "เลขที่เอกสาร", "วันที่", "คลังต้นทาง", "ปลายทาง", "เลขคัสซี", "สินค้า", "จำนวน", "มูลค่าสินค้า", "ค่าขนย้าย"],
      rows: documents.map((d, idx) => [
        idx + 1,
        d.status === "I" ? "ยกเลิก" : "ปกติ",
        formatDocNo(d.doc_no),
        d.doc_date_formatted,
        `${d.from_whs} — ${d.from_whs_name}`,
        `${d.dest_branch} — ${d.dest_branch_name}`,
        d.frame_no,
        d.item_name,
        d.total_qty,
        d.total_cost,
        d.total_freight,
      ]),
      summary: {
        จำนวนเอกสาร: documents.length,
        จำนวนรวม: totalQtySum,
        มูลค่าสินค้ารวม: totalCostSum,
        ค่าขนย้ายรวม: totalFreightSum,
      },
    })
  }, [documents, filterCompany, filterBranch, dateFrom, dateTo, totalQtySum, totalCostSum, totalFreightSum])


  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lookupKind || cancelTarget || printOpen) {
        if (e.key === "Escape" || e.key === "F12") {
          e.preventDefault()
          setLookupKind(null)
          setCancelTarget(null)
          setPrintOpen(false)
        }
        return
      }
      if (e.key === "F3") {
        e.preventDefault()
        handleExitProgram()
      } else if (screen === "LIST") {
        if (e.key === "F1") {
          e.preventDefault()
          handleOpenCreate()
        } else if (e.key === "F5") {
          e.preventDefault()
          if (activeSelectedDoc) {
            handleOpenDetail(activeSelectedDoc, activeSelectedDoc.is_editable ? "EDIT" : "VIEW")
          } else {
            fetchDocuments(false)
          }
        } else if (e.key === "F8" && activeSelectedDoc) {
          e.preventDefault()
          handleOpenPrintPreview(activeSelectedDoc)
        } else if (e.key === "F4" && activeSelectedDoc && activeSelectedDoc.is_cancellable) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget(activeSelectedDoc)
        } else if (e.key === "F6") {
          e.preventDefault()
          handleExportExcel()
        }
      } else if (screen === "FORM") {
        if (e.key === "F4" && !isReadOnly) {
          e.preventDefault()
          setLineTargetIdx(null)
          setLookupKind("STOCK_VEHICLE")
          loadStockVehicles(companyCode, branchCode, destBranch, formFromWhs)
        } else if (e.key === "F9" && !e.shiftKey && !isReadOnly) {
          e.preventDefault()
          handleSaveDocument()
        } else if (
          (e.key === "F21" || (e.key === "F9" && e.shiftKey)) &&
          !isReadOnly &&
          formMode === "EDIT" &&
          isCancellableCurrent &&
          currentRecForCancel
        ) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget(currentRecForCancel)
        } else if (e.key === "F8" && formMode !== "CREATE" && printData) {
          e.preventDefault()
          setPrintOpen(true)
        } else if (e.key === "F12") {
          e.preventDefault()
          setScreen("LIST")
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    lookupKind, cancelTarget, printOpen, screen, activeSelectedDoc, isReadOnly,
    formMode, isCancellableCurrent, currentRecForCancel, printData, handleExitProgram,
    handleOpenCreate, handleOpenDetail, fetchDocuments, handleOpenPrintPreview,
    handleExportExcel, handleSaveDocument, loadStockVehicles, companyCode, branchCode,
    destBranch, formFromWhs,
  ])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {screen === "LIST" ? (
        <>
          {/* ส่วนหัวหน้าจอแบบ Zero-Action Header ภาษาไทยล้วน */}
          <div className="border-b bg-card px-4 py-2 shrink-0 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-4 h-4 text-blue-600" />
              </div>
              <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                ขั้นตอนการโอนออกสินค้า ระหว่างสาขา
              </h1>
            </div>
            <div className="text-[11px] text-muted-foreground shrink-0 hidden sm:block">
              ทั้งหมด <span className="font-semibold text-foreground">{documents.length}</span> เอกสาร ·{" "}
              จำนวนรวม <span className="font-mono font-semibold text-foreground">{totalQtySum.toLocaleString("en-US")}</span> คัน ·{" "}
              มูลค่าสินค้ารวม <span className="font-mono font-bold text-foreground">{formatCurrency(totalCostSum)}</span> บาท
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
            <Icm250FilterBar
              companies={companies}
              branches={branchesForList}
              warehouses={warehouses}
              filterCompany={filterCompany}
              onFilterCompanyChange={setFilterCompany}
              filterBranch={filterBranch}
              onFilterBranchChange={setFilterBranch}
              filterDestBranch={filterDestBranch}
              onFilterDestBranchChange={setFilterDestBranch}
              filterDocCode={filterDocCode}
              onFilterDocCodeChange={setFilterDocCode}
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
              onSearch={() => fetchDocuments(true)}
              onShowAllDates={() => {
                setDateFrom("")
                setDateTo("")
              }}
              onResetDefaults={() => {
                setFilterCompany("99")
                setFilterBranch("00")
                setFilterDestBranch("ALL")
                setFilterDocCode("221")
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

            {/* ตารางรายการเอกสาร (Scroll ภายในเท่านั้น, แบ่งหน้าละ 10 แถว) */}
            <div className="flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden">
              <div className="flex-1 min-h-0 overflow-auto">
                <Table className="text-xs">
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs border-b border-border">
                    <TableRow className="h-8">
                      <TableHead className="w-10 text-center font-bold">#</TableHead>
                      <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                      <TableHead className="w-28 font-bold">เลขที่เอกสาร</TableHead>
                      <TableHead className="w-24 font-bold">วันที่</TableHead>
                      <TableHead className="min-w-[140px] font-bold">คลังต้นทาง</TableHead>
                      <TableHead className="min-w-[140px] font-bold">คลังปลายทาง</TableHead>
                      <TableHead className="min-w-[200px] font-bold">เลขคัสซี / รุ่นสินค้า</TableHead>
                      <TableHead className="w-16 text-right font-bold">จำนวน</TableHead>
                      <TableHead className="w-28 text-right font-bold">มูลค่าสินค้า</TableHead>
                      <TableHead className="w-24 text-right font-bold">ค่าขนย้าย</TableHead>
                      <TableHead className="w-32 text-center font-bold">การจัดการ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingList ? (
                      <TableRow>
                        <TableCell colSpan={11} className="text-center py-10 text-muted-foreground">
                          กำลังโหลดข้อมูลรายการใบโอนออกสินค้า...
                        </TableCell>
                      </TableRow>
                    ) : pagedDocs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="text-center py-10 text-muted-foreground">
                          ไม่พบรายการใบโอนออกสินค้าระหว่างสาขาในช่วงเงื่อนไขที่เลือก
                        </TableCell>
                      </TableRow>
                    ) : (
                      pagedDocs.map((rec, idx) => {
                        const rowNo = (safePage - 1) * PAGE_SIZE + idx + 1
                        const isCancelled = rec.status === "I"
                        const isSelected = idx === selectedRowIdx
                        return (
                          <TableRow
                            key={`${rec.company_code}-${rec.branch_code}-${rec.doc_code}-${rec.doc_no}`}
                            onClick={() => setSelectedRowIdx(idx)}
                            onDoubleClick={() =>
                              handleOpenDetail(rec, rec.is_editable ? "EDIT" : "VIEW")
                            }
                            title="ดับเบิลคลิกเพื่อดูรายละเอียดหรือแก้ไขเอกสาร"
                            className={cn(
                              "cursor-pointer border-b transition-colors",
                              isSelected
                                ? "bg-blue-50/90 dark:bg-blue-950/40"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/40",
                              isCancelled && "opacity-75"
                            )}
                          >
                            <TableCell className="text-center font-mono text-muted-foreground">{rowNo}</TableCell>
                            <TableCell className="text-center">
                              {isCancelled ? (
                                <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                  ยกเลิก
                                </span>
                              ) : (
                                <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                  ปกติ
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                              {formatDocNo(rec.doc_no)}
                            </TableCell>
                            <TableCell className="font-mono">{rec.doc_date_formatted}</TableCell>
                            <TableCell>
                              {rec.from_whs} — {rec.from_whs_name}
                            </TableCell>
                            <TableCell>
                              {rec.dest_branch ? `${rec.dest_branch} — ${rec.dest_branch_name}` : "-"}
                            </TableCell>
                            <TableCell>
                              <div className="font-mono font-semibold text-foreground">
                                {rec.frame_no}
                                {rec.item_count > 1 && (
                                  <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                    +{rec.item_count - 1}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-muted-foreground truncate max-w-[220px]">
                                {rec.item_name}
                              </div>
                            </TableCell>
                            <TableCell className="text-right font-mono">{rec.total_qty.toLocaleString("en-US")}</TableCell>
                            <TableCell className="text-right font-mono font-semibold">
                              {formatCurrency(rec.total_cost)}
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              {formatCurrency(rec.total_freight)}
                            </TableCell>
                            <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    handleOpenDetail(rec, rec.is_editable ? "EDIT" : "VIEW")
                                  }
                                  className="h-6 px-2 text-[11px] gap-1"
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
                                  title="พิมพ์ใบโอนย้ายสินค้า"
                                  onClick={() => handleOpenPrintPreview(rec)}
                                  className="h-6 w-6 p-0 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                                >
                                  <Printer className="w-3 h-3" />
                                </Button>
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
                  ทั้งหมด <span className="font-semibold text-foreground">{documents.length}</span> รายการ (หน้าละ {PAGE_SIZE} แถว) · มูลค่าสินค้ารวม{" "}
                  <span className="font-mono font-bold text-foreground">{formatCurrency(totalCostSum)}</span> บาท · ค่าขนย้ายรวม{" "}
                  <span className="font-mono font-bold text-foreground">{formatCurrency(totalFreightSum)}</span> บาท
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

          {/* แถบปุ่มคำสั่งแถวเดียวตรึงล่างสุดของหน้ารายการ */}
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
                disabled={!activeSelectedDoc}
                onClick={() =>
                  activeSelectedDoc &&
                  handleOpenDetail(activeSelectedDoc, activeSelectedDoc.is_editable ? "EDIT" : "VIEW")
                }
                className="h-7 px-2.5 text-xs gap-1"
              >
                <Edit3 className="w-3.5 h-3.5" />
                แก้ไข (F5)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!activeSelectedDoc}
                onClick={() => activeSelectedDoc && handleOpenPrintPreview(activeSelectedDoc)}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-600" />
                ดูรายละเอียด / พิมพ์ (F8)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!activeSelectedDoc || !activeSelectedDoc.is_cancellable}
                onClick={() => {
                  if (!activeSelectedDoc) return
                  setCancelError("")
                  setCancelTarget(activeSelectedDoc)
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
                onClick={handleExportExcel}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                ส่งออกข้อมูล (F6)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchDocuments(false)}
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
          <div className="border-b bg-card px-4 py-2 shrink-0 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-4 h-4 text-blue-600" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {formMode === "CREATE"
                    ? "สร้างใบโอนออกสินค้าระหว่างสาขา"
                    : formMode === "EDIT"
                    ? `แก้ไขใบโอนออกสินค้าระหว่างสาขา เลขที่ ${docNoDisplay}`
                    : `แสดงรายละเอียดใบโอนออกสินค้าระหว่างสาขา เลขที่ ${docNoDisplay}`}
                </div>
              </div>
            </div>
            <Badge variant={formMode === "VIEW" ? "secondary" : "default"} className="text-xs shrink-0">
              {formMode === "CREATE" ? "สร้างเอกสารใหม่" : formMode === "EDIT" ? "กำลังแก้ไขข้อมูล" : "ดูข้อมูลอย่างเดียว"}
            </Badge>
          </div>

          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
            <Icm250HeaderCard
              mode={formMode}
              isReadOnly={isReadOnly}
              companies={companies}
              branches={branchesForForm}
              warehouses={warehouses}
              companyCode={companyCode}
              onCompanyChange={(v) => {
                clearFieldError("companyCode")
                setCompanyCode(v)
              }}
              branchCode={branchCode}
              onBranchChange={(v) => {
                clearFieldError("branchCode")
                setBranchCode(v)
                const nextW = branchToFromWhs(v)
                setFormFromWhs(nextW)
                if (destBranch === nextW) setDestBranch("")
                setItems([])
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
              fromWhs={formFromWhs}
              fromWhsName={formFromWhsName}
              onFromWhsChange={(v) => {
                clearFieldError("fromWhs")
                setFormFromWhs(v)
                if (destBranch === v) setDestBranch("")
                setItems([])
              }}
              destBranch={destBranch}
              onDestBranchChange={(v) => {
                clearFieldError("destBranch")
                setDestBranch(v)
              }}
              onOpenDestLookup={() => {
                setLineTargetIdx(null)
                setLookupKind("DEST_WHS")
              }}
              freightAmount={freightAmount}
              onFreightAmountChange={(v) => {
                setFreightEditedManually(true)
                setFreightAmount(v)
              }}
              description={description}
              onDescriptionChange={(v) => {
                setDescEditedManually(true)
                setDescription(v)
              }}
              remarks1={remarks1}
              onRemarks1Change={setRemarks1}
              remarks2={remarks2}
              onRemarks2Change={setRemarks2}
              formError={formError}
              errorFields={errorFields}
            />

            <Icm250DetailTable
              mode={formMode}
              isReadOnly={isReadOnly}
              stockVehicles={displayStockVehicles}
              loadingStock={loadingStock}
              selectedItems={items}
              glEntries={glEntries}
              fromWhs={formFromWhs}
              destBranch={destBranch}
              onToggleVehicle={handleToggleVehicle}
              onToggleAllVisible={handleToggleAllVisible}
              onOpenStockLookup={() => {
                setLineTargetIdx(null)
                setLookupKind("STOCK_VEHICLE")
                loadStockVehicles(companyCode, branchCode, destBranch, formFromWhs)
              }}
              hasItemsError={Boolean(errorFields.items)}
            />

            {/* แถบสรุปยอดท้ายตาราง (สไตล์เดียวกับหน้า รับจากบริษัทขนส่ง) */}
            <div className="rounded-md border bg-card px-4 py-2 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs shrink-0">
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span>
                  คลังต้นทาง:{" "}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {formFromWhsName && formFromWhsName !== formFromWhs ? `${formFromWhs} — ${formFromWhsName}` : formFromWhs}
                  </strong>
                </span>
                <span className="text-muted-foreground">→</span>
                <span>
                  คลังปลายทาง:{" "}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {destBranch
                      ? (() => {
                          const dn = warehouses.find((w) => w.code === destBranch)?.name
                          return dn && dn !== destBranch ? `${destBranch} — ${dn}` : destBranch
                        })()
                      : "ยังไม่ระบุ"}
                  </strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <span className="text-muted-foreground mr-1">จำนวนรถ:</span>
                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                    {formTotals.qty.toLocaleString("en-US")} คัน
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground mr-1">มูลค่าทุนรวม:</span>
                  <span className="font-mono font-bold text-foreground">{formatCurrency(formTotals.cost)} บาท</span>
                </div>
                <div>
                  <span className="text-muted-foreground mr-1">ค่าขนย้าย:</span>
                  <span className="font-mono font-bold text-foreground">{formatCurrency(freightAmount)} บาท</span>
                </div>
                <div className="pl-3 border-l border-border">
                  <span className="text-muted-foreground mr-1">มูลค่ารวมทั้งสิ้น:</span>
                  <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(formTotals.cost + (Number(freightAmount) || 0))} บาท
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* แถบปุ่มคำสั่งแถวเดียวตรึงล่างสุดของหน้าฟอร์ม */}
          <div className="px-3 py-1.5 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <div className="flex items-center gap-1.5 shrink-0">
              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSaveDocument}
                  className="h-7 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {saving ? "กำลังบันทึก..." : formMode === "EDIT" ? "บันทึกการแก้ไข (F9)" : "บันทึกเอกสาร (F9)"}
                </Button>
              )}
              {isReadOnly && isEditableCurrent && (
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
              {formMode !== "CREATE" && printData && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPrintOpen(true)}
                  className="h-7 px-3 text-xs gap-1.5 font-semibold"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-600" />
                  พิมพ์ใบโอนย้ายสินค้า (F8)
                </Button>
              )}
              {!isReadOnly && formMode === "EDIT" && isCancellableCurrent && currentRecForCancel && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelError("")
                    setCancelTarget(currentRecForCancel)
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

      <Icm250LookupModal
        kind={lookupKind}
        onClose={() => {
          setLookupKind(null)
          setLineTargetIdx(null)
        }}
        fromWhs={formFromWhs}
        fromWhsLabel={`${formFromWhs} — ${formFromWhsName}`}
        stockVehicles={stockVehicles}
        warehouses={warehouses}
        colors={colors}
        loading={loadingStock}
        multiSelect={lookupKind === "STOCK_VEHICLE" && lineTargetIdx === null}
        selectedFrameNos={items.map((it) => it.frame_no).filter(Boolean)}
        onSearchStock={handleSearchStock}
        onSelectMultipleVehicles={(vehicles) => {
          clearFieldError("items")
          const nowTs = Date.now()
          setItems((prev) => {
            const validExisting = prev.filter((it) => it.frame_no.trim().length > 0)
            const existingSet = new Set(validExisting.map((it) => it.frame_no.trim().toUpperCase()))
            const additions: Icm250LineForm[] = []
            vehicles.forEach((v, i) => {
              const frameKey = (v.frame_no || "").trim().toUpperCase()
              if (!frameKey || existingSet.has(frameKey)) return
              existingSet.add(frameKey)
              const sameFrameRows = stockVehicles.filter((x) => x.frame_no === v.frame_no)
              const sumCost =
                sameFrameRows.reduce((s, m) => s + (Number(m.unit_cost) || 0), 0) || v.unit_cost
              const baseLine = createEmptyIcm250Line(validExisting.length + additions.length + 1, formFromWhs, destBranch)
              additions.push({
                ...baseLine,
                id: `ln-${nowTs}-${i}-${v.frame_no}`,
                frame_no: v.frame_no,
                engine_no: v.engine_no,
                item_code: v.item_code,
                item_name: v.item_name,
                unit_name: v.unit_name || "คัน",
                color_code: v.color_code,
                color_name: v.color_name,
                qty: v.qty1 || 1,
                unit_cost: Math.round(sumCost * 100) / 100,
              })
            })
            return [...validExisting, ...additions].map((it, idx) => ({
              ...it,
              seq_no: (idx + 1) * 10,
            }))
          })
          if (freightAmount === 0) {
            const withFreight = vehicles.find((v) => Number(v.freight_amount) > 0)
            if (withFreight) setFreightAmount(withFreight.freight_amount)
          }
        }}
        onSelectVehicle={(v) => {
          clearFieldError("items")
          const target = lineTargetIdx !== null ? lineTargetIdx : 0
          const sameFrameRows = stockVehicles.filter((x) => x.frame_no === v.frame_no)
          const sumCost = sameFrameRows.reduce((s, m) => s + (Number(m.unit_cost) || 0), 0) || v.unit_cost
          setItems((prev) =>
            prev.map((it, i) =>
              i === target
                ? {
                    ...it,
                    frame_no: v.frame_no,
                    engine_no: v.engine_no,
                    item_code: v.item_code,
                    item_name: v.item_name,
                    unit_name: v.unit_name || "คัน",
                    color_code: v.color_code,
                    color_name: v.color_name,
                    qty: v.qty1 || 1,
                    unit_cost: Math.round(sumCost * 100) / 100,
                  }
                : it
            )
          )
          if (freightAmount === 0 && v.freight_amount > 0) {
            setFreightAmount(v.freight_amount)
          }
        }}
        onSelectCode={(kind, code, name) => {
          if (kind === "DEST_WHS") {
            clearFieldError("destBranch")
            setDestBranch(code)
          } else if (kind === "COLOR" && lineTargetIdx !== null) {
            clearFieldError("items")
            setItems((prev) =>
              prev.map((it, i) => (i === lineTargetIdx ? { ...it, color_code: code, color_name: name } : it))
            )
          }
        }}
      />

      <Icm250CancelDialog
        target={cancelTarget}
        cancelling={cancelling}
        errorMsg={cancelError}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <Icm250PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
        glEntries={glEntries}
        onMarkedPrinted={() => {
          setPrintData((prev) => (prev ? { ...prev, is_printed: true } : prev))
          fetchDocuments(false)
        }}
      />
    </div>
  )
}
