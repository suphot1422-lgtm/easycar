"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  FileSpreadsheet,
  Printer,
  LogOut,
  Package,
  Coins,
  Cpu,
  Layers,
  Building2,
  Car,
  Boxes,
  History,
  ArrowRightLeft,
  PieChart,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 15

type InquiryTab =
  | "f1_name"
  | "f2_cost"
  | "f3_engine"
  | "f4_product"
  | "f5_warehouse"
  | "f6_frame"
  | "f7_lot"
  | "f8_wh_lot"
  | "f9_year_detail"
  | "f10_movement"
  | "f11_summary"

interface TabConfig {
  key: InquiryTab
  fKey: string
  label: string
  subTitle: string
  icon: any
}

const TABS: TabConfig[] = [
  { key: "f1_name", fKey: "F1", label: "ค้นหาตามชื่อสินค้า", subTitle: "F1 - ค้นหาตามชื่อสินค้า (Search Name)", icon: Package },
  { key: "f2_cost", fKey: "F2", label: "ข้อมูลสินค้า/ราคา", subTitle: "F2 - ข้อมูลต้นทุนและราคาสินค้า (Item Information)", icon: Coins },
  { key: "f3_engine", fKey: "F3", label: "ข้อมูลคัสซี/เครื่องยนต์", subTitle: "F3 - ข้อมูลเลขคัสซี เครื่องยนต์ และลูกค้า (Frame Information)", icon: Cpu },
  { key: "f4_product", fKey: "F4", label: "สต็อกตามรหัสสินค้า", subTitle: "F4 - สอบถามสต็อกตามรหัสสินค้า (Stock By Product)", icon: Layers },
  { key: "f5_warehouse", fKey: "F5", label: "สต็อกตามคลังสินค้า", subTitle: "F5 - สอบถามสต็อกตามคลังสินค้า (Stock By Warehouse)", icon: Building2 },
  { key: "f6_frame", fKey: "F6", label: "สต็อกตามเลขคัสซี", subTitle: "F6 - สอบถามสต็อกตามเลขคัสซี (Stock By Frame No.)", icon: Car },
  { key: "f7_lot", fKey: "F7", label: "สต็อกตามสินค้า/Lot", subTitle: "F7 - สอบถามสต็อกตามรหัสสินค้าและ Lot (Stock By Product/Lot)", icon: Boxes },
  { key: "f8_wh_lot", fKey: "F8", label: "สต็อกตามคลัง/Lot", subTitle: "F8 - สอบถามสต็อกตามคลังสินค้าและ Lot (Stock By W.H./Lot)", icon: Boxes },
  { key: "f9_year_detail", fKey: "F9", label: "เคลื่อนไหวสะสมรายปี", subTitle: "F9 - รายละเอียดการเคลื่อนไหวสะสมรายปี (Year Movement Detail)", icon: History },
  { key: "f10_movement", fKey: "F10", label: "เคลื่อนไหวละเอียด", subTitle: "F10 - รายละเอียดการเคลื่อนไหวสินค้า (Movement In Detail)", icon: ArrowRightLeft },
  { key: "f11_summary", fKey: "F11", label: "สรุปการเคลื่อนไหว", subTitle: "F11 - สรุปการเคลื่อนไหวสินค้า (Movement In Summary)", icon: PieChart },
]

export default function ICQ110CPage() {
  const router = useRouter()
  const printIframeRef = useRef<HTMLIFrameElement>(null)

  // Parameters matching SCRN01 / SCRN02
  const [activeTab, setActiveTab] = useState<InquiryTab>("f1_name")
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("")
  const [itemCodeInput, setItemCodeInput] = useState<string>("")
  const [namePrefixInput, setNamePrefixInput] = useState<string>("")
  const [frameNoInput, setFrameNoInput] = useState<string>("")
  const [searchQuery, setSearchQuery] = useState<string>("")

  // Validation & Inline Soft-Red Alert state
  const [formError, setFormError] = useState<string>("")
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  // Data state
  const [headerInfo, setHeaderInfo] = useState<any>({})
  const [items, setItems] = useState<any[]>([])
  const [summaryInfo, setSummaryInfo] = useState<any>({})
  const [loading, setLoading] = useState<boolean>(true)
  const [page, setPage] = useState<number>(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [printModalOpen, setPrintModalOpen] = useState<boolean>(false)

  // Prompt F4 Lookup Modals
  const [productLookupOpen, setProductLookupOpen] = useState<boolean>(false)
  const [productLookupSearch, setProductLookupSearch] = useState<string>("")
  const [productLookupItems, setProductLookupItems] = useState<any[]>([])
  const [productLookupLoading, setProductLookupLoading] = useState<boolean>(false)

  const [frameLookupOpen, setFrameLookupOpen] = useState<boolean>(false)
  const [frameLookupSearch, setFrameLookupSearch] = useState<string>("")
  const [frameLookupItems, setFrameLookupItems] = useState<any[]>([])
  const [frameLookupLoading, setFrameLookupLoading] = useState<boolean>(false)

  // Warehouses list
  const [warehouses, setWarehouses] = useState<{ code: string; name: string }[]>([])

  useEffect(() => {
    fetch("/api/v1/inv/warehouses")
      .then((res) => res.json())
      .then((data) => {
        if (data.items) {
          setWarehouses(data.items.map((w: any) => ({ code: w.code, name: w.name })))
        }
      })
      .catch(() => {})
  }, [])

  // Validate required parameters for each inquiry function (matching CHK / RTN004-RTN011)
  const validateTabParams = useCallback(
    (tab: InquiryTab, itn: string, whs: string, frm: string): { valid: boolean; msg: string; fields: Record<string, boolean> } => {
      const cleanItn = itn.trim()
      const cleanWhs = whs.trim()
      const cleanFrm = frm.trim()

      if (tab === "f4_product" || tab === "f7_lot") {
        if (!cleanItn) {
          return {
            valid: false,
            msg: `กรุณาระบุ "รหัสสินค้า" ก่อนกดสืบค้น (${tab === "f4_product" ? "F4 สต็อกตามรหัสสินค้า" : "F7 สต็อกตามสินค้า/Lot"})`,
            fields: { item_code: true },
          }
        }
      } else if (tab === "f5_warehouse" || tab === "f8_wh_lot") {
        if (!cleanWhs) {
          return {
            valid: false,
            msg: `กรุณาเลือก "คลังสินค้า" ก่อนกดสืบค้น (${tab === "f5_warehouse" ? "F5 สต็อกตามคลังสินค้า" : "F8 สต็อกตามคลัง/Lot"})`,
            fields: { warehouse: true },
          }
        }
      } else if (tab === "f6_frame") {
        if (!cleanFrm) {
          return {
            valid: false,
            msg: `กรุณาระบุ "เลขคัสซี" ก่อนกดสืบค้น (F6 สต็อกตามเลขคัสซี)`,
            fields: { frame_no: true },
          }
        }
      } else if (tab === "f9_year_detail" || tab === "f10_movement" || tab === "f11_summary") {
        const label =
          tab === "f9_year_detail"
            ? "F9 เคลื่อนไหวสะสมรายปี"
            : tab === "f10_movement"
            ? "F10 เคลื่อนไหวละเอียด"
            : "F11 สรุปการเคลื่อนไหว"
        if (!cleanItn && !cleanWhs) {
          return {
            valid: false,
            msg: `กรุณาระบุ "รหัสสินค้า" และเลือก "คลังสินค้า" ก่อนกดสืบค้น (${label})`,
            fields: { item_code: true, warehouse: true },
          }
        }
        if (!cleanItn) {
          return {
            valid: false,
            msg: `กรุณาระบุ "รหัสสินค้า" ก่อนกดสืบค้น (${label})`,
            fields: { item_code: true },
          }
        }
        if (!cleanWhs) {
          return {
            valid: false,
            msg: `กรุณาเลือก "คลังสินค้า" ก่อนกดสืบค้น (${label})`,
            fields: { warehouse: true },
          }
        }
      }
      return { valid: true, msg: "", fields: {} }
    },
    []
  )

  const executeInquiry = useCallback(
    async (
      tabToRun: InquiryTab,
      itnVal: string,
      whsVal: string,
      frmVal: string,
      schVal: string,
      qVal: string
    ) => {
      const check = validateTabParams(tabToRun, itnVal, whsVal, frmVal)
      if (!check.valid) {
        setFormError(check.msg)
        setErrorFields(check.fields)
        setItems([])
        setHeaderInfo({})
        setSummaryInfo({})
        setLoading(false)
        return
      }

      setFormError("")
      setErrorFields({})
      setLoading(true)

      try {
        const url = new URL("/api/v1/inv/icq110", window.location.origin)
        url.searchParams.set("inquiry_type", tabToRun)
        url.searchParams.set("company", "99")
        url.searchParams.set("branch", "00")
        url.searchParams.set("limit", "1500")

        if (whsVal.trim()) {
          url.searchParams.set("warehouse", whsVal.trim())
        }
        // In F1 (Search Name), only filter by item_code if user didn't just click a row
        if (itnVal.trim() && tabToRun !== "f1_name") {
          url.searchParams.set("item_code", itnVal.trim())
        }
        if (frmVal.trim() && tabToRun !== "f1_name" && tabToRun !== "f2_cost") {
          url.searchParams.set("frame_no", frmVal.trim())
        }
        if (schVal.trim()) {
          url.searchParams.set("name_prefix", schVal.trim())
        }
        if (qVal.trim()) {
          url.searchParams.set("search", qVal.trim())
        }

        const res = await fetch(url.toString())
        if (!res.ok) throw new Error("Failed to fetch")
        const data = await res.json()
        const fetchedItems = data.items || []
        setItems(fetchedItems)
        setHeaderInfo(data.header || {})
        setSummaryInfo(data.summary || {})
        if (fetchedItems.length === 0) {
          setFormError("ไม่พบข้อมูลตามเงื่อนไขที่ระบุในระบบ")
        }
      } catch (err) {
        console.error(err)
        setItems([])
        setHeaderInfo({})
        setSummaryInfo({})
        setFormError("เกิดข้อผิดพลาดในการดึงข้อมูลสืบค้นสินค้าคงคลัง")
      } finally {
        setLoading(false)
      }
    },
    [validateTabParams]
  )

  // Initial load (F1 Search Name)
  useEffect(() => {
    executeInquiry("f1_name", "", "", "", "", "")
  }, [executeInquiry])

  const handleTabChange = useCallback(
    (tab: InquiryTab) => {
      setActiveTab(tab)
      setPage(1)
      setSelectedRowIndex(null)
      executeInquiry(tab, itemCodeInput, selectedWarehouse, frameNoInput, namePrefixInput, searchQuery)
    },
    [executeInquiry, itemCodeInput, selectedWarehouse, frameNoInput, namePrefixInput, searchQuery]
  )

  const handleManualSearch = useCallback(() => {
    setPage(1)
    setSelectedRowIndex(null)
    executeInquiry(activeTab, itemCodeInput, selectedWarehouse, frameNoInput, namePrefixInput, searchQuery)
  }, [executeInquiry, activeTab, itemCodeInput, selectedWarehouse, frameNoInput, namePrefixInput, searchQuery])

  // Open Product Lookup Modal
  const openProductLookup = async (initialQuery = "") => {
    setProductLookupOpen(true)
    setProductLookupSearch(initialQuery)
    setProductLookupLoading(true)
    try {
      const url = new URL("/api/v1/inv/icq110", window.location.origin)
      url.searchParams.set("inquiry_type", "f1_name")
      url.searchParams.set("limit", "200")
      if (initialQuery.trim()) {
        url.searchParams.set("search", initialQuery.trim())
      }
      const res = await fetch(url.toString())
      const data = await res.json()
      setProductLookupItems(data.items || [])
    } catch {
      setProductLookupItems([])
    } finally {
      setProductLookupLoading(false)
    }
  }

  // Open Frame Lookup Modal
  const openFrameLookup = async (initialQuery = "") => {
    setFrameLookupOpen(true)
    setFrameLookupSearch(initialQuery)
    setFrameLookupLoading(true)
    try {
      const url = new URL("/api/v1/inv/icq110", window.location.origin)
      url.searchParams.set("inquiry_type", "f3_engine")
      url.searchParams.set("limit", "200")
      if (initialQuery.trim()) {
        url.searchParams.set("search", initialQuery.trim())
      }
      const res = await fetch(url.toString())
      const data = await res.json()
      setFrameLookupItems(data.items || [])
    } catch {
      setFrameLookupItems([])
    } finally {
      setFrameLookupLoading(false)
    }
  }

  // Row selection copies key fields into parameter bar for seamless F4-F11 drill-down
  const handleSelectRow = (r: any, actualIdx: number) => {
    setSelectedRowIndex(actualIdx)
    if (r.row_type && r.row_type !== "detail") return
    if (r.item_code && r.item_code !== "**") {
      setItemCodeInput(r.item_code)
      setErrorFields((prev) => ({ ...prev, item_code: false }))
    }
    if (r.frame_no || (r.chassis_no && !String(r.chassis_no).startsWith("**") && !String(r.chassis_no).startsWith("Total"))) {
      setFrameNoInput(r.frame_no || r.chassis_no)
      setErrorFields((prev) => ({ ...prev, frame_no: false }))
    }
    if (r.warehouse) {
      setSelectedWarehouse(r.warehouse)
      setErrorFields((prev) => ({ ...prev, warehouse: false }))
    }
  }

  // Client-side quick filter
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items
    const q = searchQuery.toLowerCase().trim()
    return items.filter((i) => {
      if (i.row_type && i.row_type !== "detail") return true
      return (
        (i.item_code && String(i.item_code).toLowerCase().includes(q)) ||
        (i.thai_name && String(i.thai_name).toLowerCase().includes(q)) ||
        (i.item_name && String(i.item_name).toLowerCase().includes(q)) ||
        (i.chassis_no && String(i.chassis_no).toLowerCase().includes(q)) ||
        (i.frame_no && String(i.frame_no).toLowerCase().includes(q)) ||
        (i.engine_no && String(i.engine_no).toLowerCase().includes(q)) ||
        (i.customer_name && String(i.customer_name).toLowerCase().includes(q)) ||
        (i.warehouse && String(i.warehouse).toLowerCase().includes(q)) ||
        (i.mov_name && String(i.mov_name).toLowerCase().includes(q)) ||
        (i.mov_code && String(i.mov_code).toLowerCase().includes(q)) ||
        (i.doc_code && String(i.doc_code).toLowerCase().includes(q)) ||
        (i.order_no && String(i.order_no).toLowerCase().includes(q))
      )
    })
  }, [items, searchQuery])

  const detailCount = useMemo(() => {
    return filteredItems.filter((r) => !r.row_type || r.row_type === "detail").length
  }, [filteredItems])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalUnits = useMemo(() => {
    if (summaryInfo && typeof summaryInfo.total_qty1 === "number") {
      return summaryInfo.total_qty1
    }
    return filteredItems
      .filter((r) => !r.row_type || r.row_type === "detail")
      .reduce((acc, cur) => acc + (Number(cur.qty1) || 0), 0)
  }, [filteredItems, summaryInfo])

  const totalAmount = useMemo(() => {
    if (summaryInfo && typeof summaryInfo.total_cost === "number") {
      return summaryInfo.total_cost
    }
    return filteredItems
      .filter((r) => !r.row_type || r.row_type === "detail")
      .reduce((acc, cur) => acc + (Number(cur.cost_amount) || Number(cur.total_cost) || 0), 0)
  }, [filteredItems, summaryInfo])

  // Format cost with trailing minus when negative (e.g. 1,849,532.71- in F11)
  const formatSignedCost = (val: number | undefined | null) => {
    const n = Number(val || 0)
    if (n < 0) {
      return `${formatCurrency(Math.abs(n))}-`
    }
    return formatCurrency(n)
  }

  // Keyboard Shortcuts F1 - F12 matching ICQ110
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (productLookupOpen || frameLookupOpen || printModalOpen) return
      if (e.key === "F1") {
        e.preventDefault()
        handleTabChange("f1_name")
      } else if (e.key === "F2") {
        e.preventDefault()
        handleTabChange("f2_cost")
      } else if (e.key === "F3" && !e.altKey) {
        e.preventDefault()
        handleTabChange("f3_engine")
      } else if (e.key === "F4") {
        e.preventDefault()
        handleTabChange("f4_product")
      } else if (e.key === "F5") {
        e.preventDefault()
        handleTabChange("f5_warehouse")
      } else if (e.key === "F6") {
        e.preventDefault()
        handleTabChange("f6_frame")
      } else if (e.key === "F7") {
        e.preventDefault()
        handleTabChange("f7_lot")
      } else if (e.key === "F8") {
        e.preventDefault()
        handleTabChange("f8_wh_lot")
      } else if (e.key === "F9") {
        e.preventDefault()
        handleTabChange("f9_year_detail")
      } else if (e.key === "F10") {
        e.preventDefault()
        handleTabChange("f10_movement")
      } else if (e.key === "F11") {
        e.preventDefault()
        handleTabChange("f11_summary")
      } else if (e.key === "F12") {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "PageDown") {
        e.preventDefault()
        setPage((p) => Math.min(totalPages, p + 1))
      } else if (e.key === "PageUp") {
        e.preventDefault()
        setPage((p) => Math.max(1, p - 1))
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, handleTabChange, totalPages, productLookupOpen, frameLookupOpen, printModalOpen])

  // Excel Export
  const handleExportExcel = () => {
    const curTab = TABS.find((t) => t.key === activeTab)
    const tabTitle = curTab ? curTab.subTitle : activeTab

    let headers: string[] = []
    let rows: (string | number | null | undefined)[][] = []

    if (activeTab === "f1_name") {
      headers = ["ลำดับ", "ชื่อสินค้า (ไทย)", "อัตราแปลงหน่วย", "หน่วยนับ #1", "หน่วยนับ #2", "รหัสสินค้า"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.thai_name || "-",
        r.convt_qty || 1,
        r.unit_1 || "-",
        r.unit_2 || "-",
        r.item_code,
      ])
    } else if (activeTab === "f2_cost") {
      headers = ["ลำดับ", "รหัสสินค้า", "ชื่อสินค้า (ไทย)", "ต้นทุนต่อหน่วย #1", "ต้นทุนต่อหน่วย #2", "ราคาขายต่อหน่วย #1", "ราคาขายต่อหน่วย #2"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.item_code,
        r.thai_name || "-",
        r.unit_cost_1,
        r.unit_cost_2,
        r.unit_price_1,
        r.unit_price_2,
      ])
    } else if (activeTab === "f3_engine") {
      headers = ["ลำดับ", "เลขคัสซี / ตัวถัง", "เลขเครื่องยนต์", "ชื่อลูกค้า"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.frame_no,
        r.engine_no || "-",
        r.customer_name || "-",
      ])
    } else if (activeTab === "f4_product") {
      headers = ["รหัสบริษัท", "กลุ่ม/รหัสสินค้า", "สี", "เลขคัสซี", "เลขเครื่องยนต์", "รหัสคลัง", "จำนวน #1", "จำนวน #2", "วันที่รับเข้า"]
      rows = filteredItems.map((r) => [
        r.company_code || "",
        r.item_code ? `${r.item_class || ""} ${r.item_code}`.trim() : "",
        r.color_code || "",
        r.chassis_no || "",
        r.engine_no || "",
        r.warehouse || "",
        r.qty1,
        r.qty2,
        r.receive_date || "",
      ])
    } else if (activeTab === "f5_warehouse") {
      headers = ["รหัสสินค้า", "สี", "เลขคัสซี", "เลขเครื่องยนต์", "จำนวน #1", "จำนวน #2", "มูลค่าทุนคงเหลือ", "เลขที่ใบสั่งขาย"]
      rows = filteredItems.map((r) => [
        r.item_code || "",
        r.color_code || "",
        r.chassis_no || "",
        r.engine_no || "",
        r.qty1,
        r.qty2,
        r.cost_amount,
        r.order_no || "",
      ])
    } else if (activeTab === "f6_frame") {
      headers = ["รหัสสินค้า", "สี", "ชื่อสินค้า", "รหัสคลัง", "จำนวน #1", "จำนวน #2", "มูลค่าทุนคงเหลือ"]
      rows = filteredItems.map((r) => [
        r.item_code || "",
        r.color_code || "",
        r.item_name || "",
        r.warehouse || "",
        r.qty1,
        r.qty2,
        r.cost_amount,
      ])
    } else if (activeTab === "f7_lot" || activeTab === "f8_wh_lot") {
      headers = ["รหัสบริษัท", "รหัสสินค้า", "สี", "เลขคัสซี", "รหัสคลัง", "Lot No.", "จำนวน #1", "จำนวน #2", "มูลค่าทุนคงเหลือ"]
      rows = filteredItems.map((r) => [
        r.company_code || "99",
        r.item_code || "",
        r.color_code || "",
        r.chassis_no || "",
        r.warehouse || "",
        r.lot_no ?? "",
        r.qty1,
        r.qty2,
        r.cost_amount,
      ])
    } else if (activeTab === "f9_year_detail" || activeTab === "f10_movement") {
      headers = ["วันที่เอกสาร", "ประเภทเอกสาร", "เลขที่เอกสาร", "รหัสเคลื่อนไหว", "ชื่อการเคลื่อนไหว", "เลขคัสซี / เลขงาน", "จากคลัง", "ไปคลัง", "จำนวน #1", "จำนวน #2", "มูลค่าทุน"]
      rows = filteredItems.map((r) => [
        r.doc_date || "",
        r.doc_code || "",
        r.doc_no || "",
        r.mov_code || "",
        r.mov_name || "",
        r.chassis_no || "",
        r.from_wh || "",
        r.to_wh || "",
        r.qty1,
        r.qty2,
        r.cost_amount,
      ])
    } else {
      headers = ["รหัสการเคลื่อนไหว", "ประเภทการเคลื่อนไหว", "จำนวน #1", "จำนวน #2", "มูลค่าทุน (บาท)"]
      rows = filteredItems.map((r) => [
        r.mov_code || "",
        r.mov_name || "",
        r.qty1,
        r.qty2,
        r.cost_amount,
      ])
    }

    exportReportToExcel({
      reportCode: "ICQ110",
      reportTitle: `สอบถามข้อมูลระบบสินค้าคงคลัง - ${tabTitle}`,
      params: {
        "บริษัท / สาขา": "99 / 00 — บ.ระยองอีซูซุเซลส์ จก. (สำนักงานใหญ่)",
        "คลังสินค้า": selectedWarehouse || "ทั้งหมด",
        "รหัสสินค้า": itemCodeInput || "ทั้งหมด",
        "เลขคัสซี": frameNoInput || "ทั้งหมด",
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการ": `${detailCount} รายการ`,
        "รวมจำนวน (#1)": totalUnits,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  // Print Handling
  const handlePrint = () => {
    if (!printIframeRef.current) return
    const iframe = printIframeRef.current
    const doc = iframe.contentWindow?.document
    if (!doc) return

    const curTab = TABS.find((t) => t.key === activeTab)
    const tabTitle = curTab ? curTab.subTitle : activeTab

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>ICQ110 - สอบถามข้อมูลระบบสินค้าคงคลัง</title>
        <style>
          @page { size: A4 landscape; margin: 8mm; }
          body { font-family: 'Sarabun', 'Courier New', monospace; font-size: 10px; margin: 0; color: #111; }
          .header { border-bottom: 2px solid #000; padding-bottom: 4px; margin-bottom: 6px; }
          .title { font-size: 13px; font-weight: bold; text-align: center; }
          .subtitle { font-size: 10px; display: flex; justify-content: space-between; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 6px; }
          th { border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 4px 2px; text-align: left; font-size: 9px; font-weight: bold; }
          td { padding: 3px 2px; border-bottom: 1px dotted #ccc; font-size: 9px; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .font-bold { font-weight: bold; }
          .total-row { border-top: 2px solid #000; border-bottom: 2px solid #000; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</div>
          <div class="title">ICQ110: สอบถามข้อมูลระบบสินค้าคงคลัง (${tabTitle})</div>
          <div class="subtitle">
            <span>คลังสินค้า: ${selectedWarehouse || "ทั้งหมด"} | รหัสสินค้า: ${itemCodeInput || "ทั้งหมด"} | เลขคัสซี: ${frameNoInput || "ทั้งหมด"}</span>
            <span>วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")} ${new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</span>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th class="text-center" style="width: 30px;">#</th>
              <th>รหัสสินค้า / การเคลื่อนไหว</th>
              <th>ชื่อสินค้า / รายละเอียด</th>
              <th>เลขคัสซี / เลขที่เอกสาร</th>
              <th>เลขเครื่องยนต์</th>
              <th class="text-center">คลัง</th>
              <th class="text-right">จำนวน #1</th>
              <th class="text-right">มูลค่าทุน / ราคา</th>
            </tr>
          </thead>
          <tbody>
            ${filteredItems
              .slice(0, 500)
              .map(
                (r, idx) => `
              <tr>
                <td class="text-center">${r.row_type && r.row_type !== "detail" ? "" : idx + 1}</td>
                <td class="font-bold">${r.item_code || r.mov_code || r.frame_no || ""}</td>
                <td>${r.thai_name || r.item_name || r.mov_name || r.customer_name || ""}</td>
                <td>${r.chassis_no || r.doc_no || ""}</td>
                <td>${r.engine_no || r.order_no || ""}</td>
                <td class="text-center">${r.warehouse || r.from_wh || ""}</td>
                <td class="text-right font-bold">${r.qty1 !== undefined ? Number(r.qty1).toLocaleString() : r.convt_qty || ""}</td>
                <td class="text-right font-bold">${formatSignedCost(r.cost_amount ?? r.unit_cost_1 ?? 0)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </body>
      </html>
    `)
    doc.close()
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
  }

  const currentTabConfig = TABS.find((t) => t.key === activeTab)

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {/* Hidden Iframe for Direct A4 Printing */}
      <iframe ref={printIframeRef} className="hidden" title="ICQ110PrintFrame" />

      {/* Top Sticky Control & Parameter Section */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-20 space-y-2">
        {/* Title & Utility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICQ110
            </span>
            <span className="text-sm font-bold text-slate-800">
              สอบถามข้อมูลระบบสินค้าคงคลังตามผลิตภัณฑ์ (Inquiry Stock Information By Product)
            </span>
            <Badge variant="outline" className="text-[11px] text-blue-700 bg-blue-50/70 border-blue-200 font-semibold">
              {currentTabConfig?.subTitle}
            </Badge>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={handleManualSearch}
              className="h-7 px-2.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-100"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              ดึงข้อมูล (Enter)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPrintModalOpen(true)}
              className="h-7 px-2.5 text-xs text-blue-700 border-blue-200 hover:bg-blue-50"
            >
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์รายงาน
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="h-7 px-2.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              ส่งออก Excel
            </Button>
            <Button
              size="sm"
              onClick={() => router.push("/inventory")}
              className="h-7 px-2.5 text-xs bg-slate-800 hover:bg-slate-900 text-white"
            >
              <LogOut className="h-3.5 w-3.5 mr-1" />
              จบการทำงาน (F12)
            </Button>
          </div>
        </div>

        {/* Parameter Bar (SCRN01 / SCRN02: Company/Branch, Item, W/H, Name, Frame) */}
        <div className="bg-slate-50 border border-slate-200 rounded p-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {/* Company / Branch */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600 font-medium">บริษัท / สาขา:</span>
              <span className="font-mono font-bold text-red-700 dark:text-red-400 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                99 / 00 — บ.ระยองอีซูซุเซลส์ จก.
              </span>
            </div>

            {/* Item Code (PRD#) */}
            <div className="flex items-center gap-1">
              <span className="text-slate-700 font-semibold">
                รหัสสินค้า
                {["f4_product", "f7_lot", "f9_year_detail", "f10_movement", "f11_summary"].includes(activeTab) && (
                  <span className="text-rose-600 ml-0.5">*</span>
                )}
                :
              </span>
              <div className="flex items-center">
                <Input
                  value={itemCodeInput}
                  onChange={(e) => {
                    setItemCodeInput(e.target.value.toUpperCase())
                    if (errorFields.item_code) {
                      setErrorFields((prev) => ({ ...prev, item_code: false }))
                      setFormError("")
                    }
                  }}
                  onKeyDown={(e) => e.key === "Enter" && handleManualSearch()}
                  className={cn(
                    "h-7 w-32 text-xs font-mono bg-white border-slate-300 uppercase rounded-r-none",
                    errorFields.item_code &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                  )}
                  maxLength={20}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openProductLookup(itemCodeInput)}
                  className="h-7 px-1.5 border-l-0 rounded-l-none bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300"
                  title="ค้นหารหัสสินค้า"
                >
                  <Search className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Warehouse (WHS#) */}
            <div className="flex items-center gap-1">
              <span className="text-slate-700 font-semibold">
                คลังสินค้า
                {["f5_warehouse", "f8_wh_lot", "f9_year_detail", "f10_movement", "f11_summary"].includes(activeTab) && (
                  <span className="text-rose-600 ml-0.5">*</span>
                )}
                :
              </span>
              <select
                value={selectedWarehouse}
                onChange={(e) => {
                  const val = e.target.value
                  setSelectedWarehouse(val)
                  setPage(1)
                  if (errorFields.warehouse) {
                    setErrorFields((prev) => ({ ...prev, warehouse: false }))
                    setFormError("")
                  }
                  executeInquiry(activeTab, itemCodeInput, val, frameNoInput, namePrefixInput, searchQuery)
                }}
                className={cn(
                  "h-7 px-2 text-xs font-mono bg-white text-slate-800 border border-slate-300 rounded shadow-sm focus:ring-1 focus:ring-blue-500",
                  errorFields.warehouse &&
                    "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                )}
              >
                <option value="">-- ไม่ระบุ / ทุกคลังสินค้า --</option>
                {warehouses.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Name Prefix (SCH# for F1 Search Name) */}
            <div className="flex items-center gap-1">
              <span className="text-slate-700 font-semibold">ชื่อสินค้า (F1):</span>
              <Input
                value={namePrefixInput}
                onChange={(e) => setNamePrefixInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleManualSearch()}
                className="h-7 w-32 text-xs bg-white border-slate-300"
                maxLength={30}
              />
            </div>

            {/* Frame / Chassis No. (SER#) */}
            <div className="flex items-center gap-1">
              <span className="text-slate-700 font-semibold">
                เลขคัสซี
                {activeTab === "f6_frame" && <span className="text-rose-600 ml-0.5">*</span>}:
              </span>
              <div className="flex items-center">
                <Input
                  value={frameNoInput}
                  onChange={(e) => {
                    setFrameNoInput(e.target.value.toUpperCase())
                    if (errorFields.frame_no) {
                      setErrorFields((prev) => ({ ...prev, frame_no: false }))
                      setFormError("")
                    }
                  }}
                  onKeyDown={(e) => e.key === "Enter" && handleManualSearch()}
                  className={cn(
                    "h-7 w-40 text-xs font-mono bg-white border-slate-300 uppercase rounded-r-none",
                    errorFields.frame_no &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                  )}
                  maxLength={20}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openFrameLookup(frameNoInput)}
                  className="h-7 px-1.5 border-l-0 rounded-l-none bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300"
                  title="ค้นหาเลขคัสซี / เลขเครื่องยนต์"
                >
                  <Search className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Quick filter inside current result */}
            <div className="flex items-center gap-1.5 ml-auto">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-slate-600">กรองในหน้า:</span>
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                className="h-7 w-36 text-xs bg-white border-slate-300"
                maxLength={30}
              />
            </div>
          </div>

          {/* Inline Soft-Red Alert Banner (Rule 5 Standard) */}
          {formError && (
            <div className="mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        {/* 11 Function Key Inquiry Tabs (F1 - F11) */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 pt-0.5 border-t border-slate-100 scrollbar-thin">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.key
            return (
              <button
                key={tab.key}
                onClick={() => handleTabChange(tab.key)}
                className={cn(
                  "flex items-center gap-1 px-2 py-1 text-xs rounded transition-all whitespace-nowrap font-medium",
                  isActive
                    ? "bg-blue-700 text-white shadow-sm font-semibold"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
                )}
                title={tab.subTitle}
              >
                <span
                  className={cn(
                    "font-mono text-[10px] font-bold px-1 rounded",
                    isActive ? "bg-blue-900 text-blue-100" : "bg-white text-slate-700 border border-slate-200"
                  )}
                >
                  {tab.fKey}
                </span>
                <Icon className="h-3 w-3 shrink-0" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        {/* Context Header Banner matching CTL04 - CTL11 */}
        {["f4_product", "f5_warehouse", "f6_frame", "f7_lot", "f8_wh_lot", "f9_year_detail", "f10_movement", "f11_summary"].includes(
          activeTab
        ) && (
          <div className="bg-blue-50/70 border border-blue-200 rounded px-3 py-1.5 text-xs flex flex-wrap items-center gap-x-6 gap-y-1 text-slate-800">
            {/* Company & Warehouse Header (CTL05, CTL06, CTL08, CTL10, CTL11) */}
            {["f5_warehouse", "f6_frame", "f8_wh_lot", "f9_year_detail", "f10_movement", "f11_summary"].includes(activeTab) && (
              <>
                <div>
                  <span className="text-slate-500 font-medium mr-1.5">รหัสบริษัท:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {headerInfo.company_code || "99"} {headerInfo.company_name || "บ.ระยองอีซูซุเซลส์ จก."}
                  </span>
                </div>
                {["f5_warehouse", "f8_wh_lot", "f9_year_detail", "f10_movement", "f11_summary"].includes(activeTab) && (
                  <div>
                    <span className="text-slate-500 font-medium mr-1.5">คลังสินค้า:</span>
                    <span className="font-mono font-bold text-blue-800">
                      {headerInfo.warehouse || selectedWarehouse || "-"}{" "}
                      <span className="font-sans font-semibold text-slate-800">{headerInfo.warehouse_name || ""}</span>
                    </span>
                  </div>
                )}
              </>
            )}

            {/* Frame & Engine Header (CTL06) */}
            {activeTab === "f6_frame" && (
              <>
                <div>
                  <span className="text-slate-500 font-medium mr-1.5">เลขคัสซี:</span>
                  <span className="font-mono font-bold text-blue-800">{headerInfo.frame_no || frameNoInput || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium mr-1.5">เลขเครื่องยนต์:</span>
                  <span className="font-mono font-bold text-emerald-700">{headerInfo.engine_no || "-"}</span>
                </div>
              </>
            )}

            {/* Product Info Header (CTL04, CTL07, CTL10, CTL11) */}
            {["f4_product", "f7_lot", "f9_year_detail", "f10_movement", "f11_summary"].includes(activeTab) && (
              <>
                <div>
                  <span className="text-slate-500 font-medium mr-1.5">รหัสสินค้า:</span>
                  <span className="font-mono font-bold text-blue-800">{headerInfo.item_code || itemCodeInput || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium mr-1.5">ชื่อสินค้า:</span>
                  <span className="font-bold text-slate-900">{headerInfo.item_name || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium mr-1.5">อัตราแปลงหน่วย:</span>
                  <span className="font-mono font-bold text-slate-900">{headerInfo.convt_qty ?? 1}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium mr-1.5">หน่วยนับ #1:</span>
                  <span className="font-semibold text-slate-900">{headerInfo.unit_1 || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium mr-1.5">หน่วยนับ #2:</span>
                  <span className="font-semibold text-slate-900">{headerInfo.unit_2 || "-"}</span>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Main Subfile Table */}
      <div className="flex-1 p-3 overflow-auto">
        <div className="bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/95 text-slate-700 sticky top-0 z-10 text-[11px]">
              {/* F1: Search Name (CTL01 / SFL01 - Image 2) */}
              {activeTab === "f1_name" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="min-w-[320px] font-bold">ชื่อสินค้า (Product Thai Name)</TableHead>
                  <TableHead className="w-28 text-right font-bold">อัตราแปลงหน่วย (Convt Qty)</TableHead>
                  <TableHead className="w-28 text-center font-bold">หน่วยนับ #1 (Unit #1)</TableHead>
                  <TableHead className="w-28 text-center font-bold">หน่วยนับ #2 (Unit #2)</TableHead>
                  <TableHead className="w-48 font-bold">รหัสสินค้า (Product Code)</TableHead>
                </TableRow>
              )}

              {/* F2: Production Fixed Infor. (CTL02 / SFL02) */}
              {activeTab === "f2_cost" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-40 font-bold">รหัสสินค้า (Product Code)</TableHead>
                  <TableHead className="min-w-[260px] font-bold">ชื่อสินค้า (ไทย)</TableHead>
                  <TableHead className="w-36 text-right font-bold">ต้นทุนต่อหน่วย #1 (Unit Cost #1)</TableHead>
                  <TableHead className="w-36 text-right font-bold">ต้นทุนต่อหน่วย #2 (Unit Cost #2)</TableHead>
                  <TableHead className="w-36 text-right font-bold text-emerald-700">ราคาขายต่อหน่วย #1 (Unit Price #1)</TableHead>
                  <TableHead className="w-36 text-right font-bold text-emerald-700">ราคาขายต่อหน่วย #2 (Unit Price #2)</TableHead>
                </TableRow>
              )}

              {/* F3: Engine Fixed Infor. (CTL03 / SFL03) */}
              {activeTab === "f3_engine" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-52 font-bold">เลขคัสซี / ตัวถัง (Frame Code)</TableHead>
                  <TableHead className="w-44 font-bold">เลขเครื่องยนต์ (Engine No.)</TableHead>
                  <TableHead className="min-w-[320px] font-bold">ชื่อลูกค้า (Customer Thai Name)</TableHead>
                </TableRow>
              )}

              {/* F4: Stock By Product (CTL04 / SFL04 - Image 3) */}
              {activeTab === "f4_product" && (
                <TableRow className="h-8">
                  <TableHead className="w-16 text-center font-bold">บริษัท (Cm Cd)</TableHead>
                  <TableHead className="w-32 font-bold">รหัสสินค้า (Cl / Item No.)</TableHead>
                  <TableHead className="w-20 text-center font-bold">สี (Color)</TableHead>
                  <TableHead className="min-w-[200px] font-bold">เลขคัสซี (Chassis No.)</TableHead>
                  <TableHead className="w-36 font-bold">เลขเครื่องยนต์ (Engine)</TableHead>
                  <TableHead className="w-24 text-center font-bold">คลัง (Whs Cde)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #1 (Qty1)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #2 (Qty2)</TableHead>
                  <TableHead className="w-28 text-center font-bold">วันที่รับเข้า (Receive Date)</TableHead>
                </TableRow>
              )}

              {/* F5: Stock By Warehouse (CTL05 / SFL05 - Image 4) */}
              {activeTab === "f5_warehouse" && (
                <TableRow className="h-8">
                  <TableHead className="w-28 font-bold">รหัสสินค้า (Product Code)</TableHead>
                  <TableHead className="w-16 text-center font-bold">สี (Col)</TableHead>
                  <TableHead className="min-w-[200px] font-bold">เลขคัสซี (Chassis No.)</TableHead>
                  <TableHead className="w-36 font-bold">เลขเครื่องยนต์ (Engine)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #1 (Qty1)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #2 (Qty2)</TableHead>
                  <TableHead className="w-40 text-right font-bold">มูลค่าทุนคงเหลือ (Cost Amount)</TableHead>
                  <TableHead className="w-32 text-center font-bold">เลขที่ใบสั่งขาย (Order#)</TableHead>
                </TableRow>
              )}

              {/* F6: Stock By Frame No. (CTL06 / SFL06) */}
              {activeTab === "f6_frame" && (
                <TableRow className="h-8">
                  <TableHead className="w-36 font-bold">รหัสสินค้า (Cl / Item No. / Color)</TableHead>
                  <TableHead className="min-w-[260px] font-bold">ชื่อสินค้า (Product Name)</TableHead>
                  <TableHead className="w-24 text-center font-bold">คลัง (Whs Cde)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #1 (Qty1)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #2 (Qty2)</TableHead>
                  <TableHead className="w-40 text-right font-bold">มูลค่าทุนคงเหลือ (Cost Amount)</TableHead>
                </TableRow>
              )}

              {/* F7: Stock By Product/Lot (CTL07 / SFL07) */}
              {activeTab === "f7_lot" && (
                <TableRow className="h-8">
                  <TableHead className="w-16 text-center font-bold">บริษัท (Cm Cd)</TableHead>
                  <TableHead className="w-36 font-bold">รหัสสินค้า / สี (Prod.Code)</TableHead>
                  <TableHead className="min-w-[200px] font-bold">เลขคัสซี (Frame No.)</TableHead>
                  <TableHead className="w-24 text-center font-bold">คลัง (Whs Cde)</TableHead>
                  <TableHead className="w-24 text-center font-bold">เลขที่ Lot (Lot No.)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #1 (Qty1)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #2 (Qty2)</TableHead>
                  <TableHead className="w-40 text-right font-bold">มูลค่าทุนคงเหลือ (Cost Amount)</TableHead>
                </TableRow>
              )}

              {/* F8: Stock By W.H./Lot (CTL08 / SFL08) */}
              {activeTab === "f8_wh_lot" && (
                <TableRow className="h-8">
                  <TableHead className="w-36 font-bold">รหัสสินค้า / สี (Prod.Code)</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ชื่อสินค้า</TableHead>
                  <TableHead className="min-w-[180px] font-bold">เลขคัสซี (Frame No.)</TableHead>
                  <TableHead className="w-24 text-center font-bold">เลขที่ Lot (Lot No.)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #1 (Qty #1)</TableHead>
                  <TableHead className="w-24 text-right font-bold">คงเหลือ #2 (Qty #2)</TableHead>
                  <TableHead className="w-40 text-right font-bold">มูลค่าทุนคงเหลือ (Cost Amount)</TableHead>
                </TableRow>
              )}

              {/* F9 & F10: Year Detail & Movement In Detail (CTL10 / SFL10) */}
              {(activeTab === "f9_year_detail" || activeTab === "f10_movement") && (
                <TableRow className="h-8">
                  <TableHead className="w-24 text-center font-bold">วันที่เอกสาร (Date)</TableHead>
                  <TableHead className="w-20 text-center font-bold">ประเภท (Doc Cde)</TableHead>
                  <TableHead className="w-24 text-center font-bold">เลขที่เอกสาร (Doc No.)</TableHead>
                  <TableHead className="w-16 text-center font-bold">รหัส (Mv Cd)</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ชื่อการเคลื่อนไหว (Mv Name)</TableHead>
                  <TableHead className="min-w-[180px] font-bold">เลขคัสซี / เลขงาน (Job No.)</TableHead>
                  <TableHead className="w-20 text-center font-bold">จากคลัง (Whs Frm)</TableHead>
                  <TableHead className="w-20 text-center font-bold">ไปคลัง (Whs To)</TableHead>
                  <TableHead className="w-24 text-right font-bold">จำนวน #1 (Qty#1)</TableHead>
                  <TableHead className="w-20 text-right font-bold">จำนวน #2 (Qty#2)</TableHead>
                  <TableHead className="w-36 text-right font-bold">มูลค่าทุน (Cost Amount)</TableHead>
                </TableRow>
              )}

              {/* F11: Movement In Summary (CTL11 / SFL11 - Image 5) */}
              {activeTab === "f11_summary" && (
                <TableRow className="h-8">
                  <TableHead className="w-40 font-bold">รหัสการเคลื่อนไหว (Movement Code)</TableHead>
                  <TableHead className="min-w-[280px] font-bold">ประเภทการเคลื่อนไหว (Movement Name)</TableHead>
                  <TableHead className="w-28 text-right font-bold">จำนวน #1 (Qty#1)</TableHead>
                  <TableHead className="w-28 text-right font-bold">จำนวน #2 (Qty#2)</TableHead>
                  <TableHead className="w-44 text-right font-bold">มูลค่าทุน (Cost Amount)</TableHead>
                </TableRow>
              )}
            </TableHeader>

            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-40 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลสืบค้นสินค้าคงคลัง...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-40 text-center text-slate-400">
                    {formError || "ไม่พบข้อมูลการสืบค้นตามเงื่อนไขที่ระบุ"}
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
                  const isSubtotal = r.row_type === "subtotal" || r.row_type === "balance_forward"
                  const isTotal = r.row_type === "total" || r.row_type === "balance_left"
                  const isReserved = Boolean(r.is_reserved)

                  return (
                    <TableRow
                      key={`row-${actualIdx}`}
                      onClick={() => handleSelectRow(r, actualIdx)}
                      className={cn(
                        "h-8 py-1 px-2.5 cursor-pointer transition-colors",
                        isTotal
                          ? "bg-slate-100/90 font-bold text-slate-900 border-t-2 border-slate-300"
                          : isSubtotal
                          ? "bg-emerald-50/70 font-bold text-emerald-700"
                          : isReserved
                          ? "bg-rose-50/60 font-semibold text-rose-600 hover:bg-rose-100/60"
                          : isSelected
                          ? "bg-blue-50 text-blue-900 border-l-2 border-l-blue-600 font-medium"
                          : "hover:bg-slate-50 text-slate-800"
                      )}
                    >
                      {/* F1: Search Name (Product Thai Name, Convt Qty, Unit #1, Unit #2, Product Code) */}
                      {activeTab === "f1_name" && (
                        <>
                          <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                            {actualIdx + 1}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900">
                            {r.thai_name || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-semibold text-slate-800 py-1">
                            {Number(r.convt_qty || 1).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-center text-slate-700 py-1">
                            {r.unit_1 || "-"}
                          </TableCell>
                          <TableCell className="text-center text-slate-700 py-1">
                            {r.unit_2 || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[12px] font-bold text-blue-700 py-1">
                            {r.item_code}
                          </TableCell>
                        </>
                      )}

                      {/* F2: Cost & Price (Product Code, Thai Name, Unit Cost #1, Unit Cost #2, Unit Price #1, Unit Price #2) */}
                      {activeTab === "f2_cost" && (
                        <>
                          <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                            {actualIdx + 1}
                          </TableCell>
                          <TableCell className="font-mono text-[12px] font-bold text-blue-700 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900 truncate max-w-[260px]">
                            {r.thai_name || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-800 py-1">
                            {formatCurrency(r.unit_cost_1)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-600 py-1">
                            {formatCurrency(r.unit_cost_2)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-emerald-700 py-1">
                            {formatCurrency(r.unit_price_1)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-emerald-600 py-1">
                            {formatCurrency(r.unit_price_2)}
                          </TableCell>
                        </>
                      )}

                      {/* F3: Engine & Customer (Frame Code, Engine No., Customer Thai Name) */}
                      {activeTab === "f3_engine" && (
                        <>
                          <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                            {actualIdx + 1}
                          </TableCell>
                          <TableCell className="font-mono text-[12px] font-bold text-blue-700 py-1">
                            {r.frame_no}
                          </TableCell>
                          <TableCell className="font-mono text-[12px] font-bold text-emerald-700 py-1">
                            {r.engine_no || "-"}
                          </TableCell>
                          <TableCell className="py-1 text-slate-900 font-medium">
                            {r.customer_name || "-"}
                          </TableCell>
                        </>
                      )}

                      {/* F4: Stock By Product (Image 3) */}
                      {activeTab === "f4_product" && (
                        <>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.display_company ?? r.company_code}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold py-1">
                            {r.display_item_code ?? r.item_code}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.color_code}
                          </TableCell>
                          <TableCell className="font-mono text-[12px] font-bold py-1">
                            {r.chassis_no}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] py-1">
                            {r.engine_no}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] font-semibold py-1">
                            {r.warehouse}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] py-1">
                            {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.receive_date}
                          </TableCell>
                        </>
                      )}

                      {/* F5: Stock By Warehouse (Image 4) */}
                      {activeTab === "f5_warehouse" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.color_code}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "font-mono text-[12px] font-bold py-1",
                              isSubtotal && "text-emerald-700 pl-4"
                            )}
                          >
                            {r.chassis_no}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] py-1">
                            {r.engine_no}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] py-1">
                            {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {formatSignedCost(r.cost_amount)}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] font-bold py-1">
                            {r.order_no}
                          </TableCell>
                        </>
                      )}

                      {/* F6: Stock By Frame No. (SFL06) */}
                      {activeTab === "f6_frame" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold py-1">
                            {r.item_code ? `${r.item_class || ""} ${r.item_code} ${r.color_code || ""}`.trim() : ""}
                          </TableCell>
                          <TableCell className="py-1 font-medium">
                            {r.item_name}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] font-semibold py-1">
                            {r.warehouse}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] py-1">
                            {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {formatSignedCost(r.cost_amount)}
                          </TableCell>
                        </>
                      )}

                      {/* F7: Stock By Product/Lot (SFL07) */}
                      {activeTab === "f7_lot" && (
                        <>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.company_code}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold py-1">
                            {r.item_code === "**"
                              ? "**"
                              : `${r.item_class || ""} ${r.item_code || ""} ${r.color_code || ""}`.trim()}
                          </TableCell>
                          <TableCell className="font-mono text-[12px] font-bold py-1">
                            {r.chassis_no}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.warehouse}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] font-bold text-amber-700 py-1">
                            {r.lot_no !== "" ? r.lot_no : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] py-1">
                            {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {formatSignedCost(r.cost_amount)}
                          </TableCell>
                        </>
                      )}

                      {/* F8: Stock By W.H./Lot (SFL08) */}
                      {activeTab === "f8_wh_lot" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold py-1">
                            {r.item_code ? `${r.item_class || ""} ${r.item_code} ${r.color_code || ""}`.trim() : ""}
                          </TableCell>
                          <TableCell className="py-1 font-medium">
                            {r.item_name}
                          </TableCell>
                          <TableCell className="font-mono text-[12px] font-bold py-1">
                            {r.chassis_no}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] font-bold text-amber-700 py-1">
                            {r.lot_no !== "" ? r.lot_no : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] py-1">
                            {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {formatSignedCost(r.cost_amount)}
                          </TableCell>
                        </>
                      )}

                      {/* F9 & F10: Year Detail & Movement In Detail (CTL10 / SFL10) */}
                      {(activeTab === "f9_year_detail" || activeTab === "f10_movement") && (
                        <>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.doc_date}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.doc_code}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.doc_no || ""}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] font-bold py-1">
                            {r.mov_code}
                          </TableCell>
                          <TableCell className="py-1 font-semibold">
                            {r.mov_name}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-bold py-1">
                            {r.chassis_no}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.from_wh}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] py-1">
                            {r.to_wh}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {r.qty1 !== undefined && r.qty1 !== 0 ? Number(r.qty1).toLocaleString() : isSubtotal || isTotal ? "0" : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] py-1">
                            {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {formatSignedCost(r.cost_amount)}
                          </TableCell>
                        </>
                      )}

                      {/* F11: Movement In Summary (CTL11 / SFL11 - Image 5) */}
                      {activeTab === "f11_summary" && (
                        <>
                          <TableCell className="font-mono text-[12px] font-bold text-blue-700 py-1">
                            {r.mov_code}
                          </TableCell>
                          <TableCell className="py-1 font-semibold">
                            {r.mov_name}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] font-bold py-1">
                            {r.qty1 !== undefined ? Number(r.qty1).toLocaleString() : "0"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[12px] py-1">
                            {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono text-[12px] font-bold py-1",
                              Number(r.cost_amount) < 0 && "text-rose-700"
                            )}
                          >
                            {formatSignedCost(r.cost_amount)}
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Bottom Sticky Footer (Pagination + Summary + Function Key Guide) */}
      <div className="sticky bottom-0 z-20 bg-white border-t border-slate-200 px-4 py-2 shadow-md flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-slate-600">
          <span>
            จำนวนรายการ: <strong className="text-slate-900 font-mono">{detailCount.toLocaleString()}</strong> รายการ
          </span>
          {!["f1_name", "f2_cost", "f3_engine"].includes(activeTab) && (
            <>
              <span>
                รวมจำนวน (#1): <strong className="text-blue-700 font-mono">{totalUnits.toLocaleString()}</strong>
              </span>
              <span>
                มูลค่ารวม: <strong className="text-rose-700 font-mono">{formatSignedCost(totalAmount)}</strong> บาท
              </span>
            </>
          )}
          <span className="text-[11px] text-slate-400 hidden lg:inline">
            (คลิกแถวในตารางเพื่อดึงรหัสสินค้า / คลัง / คัสซี ไปใช้สืบค้น F4–F11 ต่อเนื่อง)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-7 px-2 text-xs text-slate-600"
            title="หน้าก่อนหน้า (PgUp)"
          >
            <ChevronLeft className="h-3.5 w-3.5 mr-0.5" />
            PgUp
          </Button>
          <span className="text-xs font-mono text-slate-700 px-2 font-semibold">
            หน้า {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-7 px-2 text-xs text-slate-600"
            title="หน้าถัดไป (PgDn)"
          >
            PgDn
            <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 px-3 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel
          </Button>
          <Button
            size="sm"
            onClick={() => router.push("/inventory")}
            className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            จบการทำงาน (F12)
          </Button>
        </div>
      </div>

      {/* Product Search Prompt Modal */}
      <Dialog open={productLookupOpen} onOpenChange={setProductLookupOpen}>
        <DialogContent className="max-w-2xl bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Package className="h-4 w-4 text-blue-600" />
              ค้นหารหัสสินค้า
            </DialogTitle>
          </DialogHeader>
          <div className="flex items-center gap-2 my-1">
            <Input
              value={productLookupSearch}
              onChange={(e) => setProductLookupSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && openProductLookup(productLookupSearch)}
              className="h-8 text-xs font-mono"
            />
            <Button size="sm" onClick={() => openProductLookup(productLookupSearch)} className="h-8 text-xs bg-blue-700 text-white">
              ค้นหา
            </Button>
          </div>
          <div className="max-h-80 overflow-auto border rounded">
            <Table>
              <TableHeader className="bg-slate-100 text-[11px] sticky top-0">
                <TableRow className="h-7">
                  <TableHead className="w-36 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="font-bold">ชื่อสินค้า (ไทย)</TableHead>
                  <TableHead className="w-20 text-center font-bold">หน่วย #1</TableHead>
                  <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs divide-y">
                {productLookupLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-slate-400">
                      กำลังค้นหา...
                    </TableCell>
                  </TableRow>
                ) : productLookupItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-slate-400">
                      ไม่พบข้อมูลสินค้า
                    </TableCell>
                  </TableRow>
                ) : (
                  productLookupItems.map((p, i) => (
                    <TableRow
                      key={i}
                      className="h-7 hover:bg-blue-50 cursor-pointer"
                      onClick={() => {
                        setItemCodeInput(p.item_code)
                        setErrorFields((prev) => ({ ...prev, item_code: false }))
                        setFormError("")
                        setProductLookupOpen(false)
                        executeInquiry(activeTab, p.item_code, selectedWarehouse, frameNoInput, namePrefixInput, searchQuery)
                      }}
                    >
                      <TableCell className="font-mono font-bold text-blue-700 py-1">{p.item_code}</TableCell>
                      <TableCell className="py-1">{p.thai_name}</TableCell>
                      <TableCell className="text-center py-1">{p.unit_1}</TableCell>
                      <TableCell className="text-center py-1">
                        <span className="text-[11px] text-blue-600 font-semibold">เลือก</span>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* Frame / Chassis Search Prompt Modal */}
      <Dialog open={frameLookupOpen} onOpenChange={setFrameLookupOpen}>
        <DialogContent className="max-w-2xl bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Car className="h-4 w-4 text-blue-600" />
              ค้นหาเลขคัสซี / เลขเครื่องยนต์
            </DialogTitle>
          </DialogHeader>
          <div className="flex items-center gap-2 my-1">
            <Input
              value={frameLookupSearch}
              onChange={(e) => setFrameLookupSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && openFrameLookup(frameLookupSearch)}
              className="h-8 text-xs font-mono"
            />
            <Button size="sm" onClick={() => openFrameLookup(frameLookupSearch)} className="h-8 text-xs bg-blue-700 text-white">
              ค้นหา
            </Button>
          </div>
          <div className="max-h-80 overflow-auto border rounded">
            <Table>
              <TableHeader className="bg-slate-100 text-[11px] sticky top-0">
                <TableRow className="h-7">
                  <TableHead className="w-48 font-bold">เลขคัสซี / ตัวถัง</TableHead>
                  <TableHead className="w-36 font-bold">เลขเครื่องยนต์</TableHead>
                  <TableHead className="font-bold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs divide-y">
                {frameLookupLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-slate-400">
                      กำลังค้นหา...
                    </TableCell>
                  </TableRow>
                ) : frameLookupItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-slate-400">
                      ไม่พบข้อมูลเลขคัสซี
                    </TableCell>
                  </TableRow>
                ) : (
                  frameLookupItems.map((f, i) => (
                    <TableRow
                      key={i}
                      className="h-7 hover:bg-blue-50 cursor-pointer"
                      onClick={() => {
                        setFrameNoInput(f.frame_no)
                        setErrorFields((prev) => ({ ...prev, frame_no: false }))
                        setFormError("")
                        setFrameLookupOpen(false)
                        executeInquiry(activeTab, itemCodeInput, selectedWarehouse, f.frame_no, namePrefixInput, searchQuery)
                      }}
                    >
                      <TableCell className="font-mono font-bold text-blue-700 py-1">{f.frame_no}</TableCell>
                      <TableCell className="font-mono text-emerald-700 py-1">{f.engine_no || "-"}</TableCell>
                      <TableCell className="py-1">{f.customer_name || "-"}</TableCell>
                      <TableCell className="text-center py-1">
                        <span className="text-[11px] text-blue-600 font-semibold">เลือก</span>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* Print Preview Modal */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-600" />
              ตัวอย่างรายงานสอบถามสินค้าคงคลัง (ICQ110)
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-auto border border-slate-200 rounded p-4 font-mono text-[11px] bg-slate-50 space-y-3">
            <div className="border-b border-slate-300 pb-2 text-center space-y-1">
              <div className="font-bold text-sm text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</div>
              <div className="font-bold text-slate-800">
                รายงานสอบถามข้อมูลระบบสินค้าคงคลัง ({currentTabConfig?.subTitle})
              </div>
              <div className="text-[10px] text-slate-500 flex justify-between pt-1">
                <span>คลังสินค้า: {selectedWarehouse || "ทั้งหมด"} | รหัสสินค้า: {itemCodeInput || "ทั้งหมด"}</span>
                <span>จำนวนข้อมูล: {detailCount} รายการ</span>
                <span>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-400 text-slate-700 text-[10px]">
                    <th className="py-1 text-center w-8">#</th>
                    <th className="py-1">รหัสสินค้า / เคลื่อนไหว</th>
                    <th className="py-1">รายละเอียด</th>
                    <th className="py-1">เลขคัสซี / เลขที่เอกสาร</th>
                    <th className="py-1 text-center">คลัง</th>
                    <th className="py-1 text-right">จำนวน #1</th>
                    <th className="py-1 text-right">มูลค่าทุน / ราคา</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-[10px]">
                  {filteredItems.slice(0, 50).map((r, idx) => (
                    <tr key={idx} className="hover:bg-white">
                      <td className="py-1 text-center text-slate-500">
                        {r.row_type && r.row_type !== "detail" ? "" : idx + 1}
                      </td>
                      <td className="py-1 font-bold text-blue-700">
                        {r.item_code || r.mov_code || r.frame_no || ""}
                      </td>
                      <td className="py-1 text-slate-800 truncate max-w-[220px]">
                        {r.thai_name || r.item_name || r.mov_name || r.customer_name || ""}
                      </td>
                      <td className="py-1 font-mono text-slate-700">
                        {r.chassis_no || r.doc_no || ""}
                      </td>
                      <td className="py-1 text-center text-slate-600">
                        {r.warehouse || r.from_wh || ""}
                      </td>
                      <td className="py-1 text-right font-bold text-slate-900">
                        {r.qty1 !== undefined ? Number(r.qty1).toLocaleString() : r.convt_qty || ""}
                      </td>
                      <td className="py-1 text-right font-bold text-rose-700">
                        {formatSignedCost(r.cost_amount ?? r.unit_cost_1 ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setPrintModalOpen(false)}>
              ปิด
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setPrintModalOpen(false)
                handlePrint()
              }}
              className="bg-blue-700 hover:bg-blue-800 text-white"
            >
              <Printer className="h-4 w-4 mr-1" />
              พิมพ์เอกสาร (A4 แนวนอน)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
