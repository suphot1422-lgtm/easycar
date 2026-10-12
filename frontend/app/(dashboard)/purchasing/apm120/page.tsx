"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  ShoppingCart, FileText, Building2, Printer, AlertTriangle, Eye
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

interface POHeader {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  order_no: number
  order_date: number
  order_date_formatted: string
  delivery_date_formatted?: string
  dept_code: string
  dept_name: string
  vendor_code: string
  vendor_name: string
  warehouse_code: string
  credit_term: number
  total_qty: number
  total_amount: number
  amount_before_vat?: number
  amount_after_vat?: number
  vat_amount?: number
  item_count: number
  po_type_name?: string
  po_type_code?: string
  vat_flag?: string
  remark?: string
  first_item_code?: string
}

interface POLineItem {
  seq_no: number
  item_code: string
  item_name?: string
  color_code?: string
  chassis_no?: string
  engine_no?: string
  qty1: number
  qty2?: number
  unit_cost1: number
  unit_cost2?: number
  note?: string
  amount: number
  status?: string
}

interface VendorItem {
  vendor_code: string
  vendor_name_th: string
  vendor_name_en?: string
  address1?: string
  address2?: string
  area_code?: string
  sub_area_code?: string
  changwat_code?: string
  order_type?: string
  tax_id?: string
  branch_head_name?: string
  full_tax_branch_line?: string
  default_dept?: string
  credit_term?: number
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
}

export default function APM120Page() {
  const router = useRouter()

  // ── View Mode: "list" (Screen 1) or "detail" (Screen 2) ──
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")

  // ── Screen 2 Active Tab: "vendor" (Tab 1) | "items" (Tab 2) ──
  const [activeTab, setActiveTab] = useState<"vendor" | "items">("vendor")

  // ── Screen 1: Filter & Listing State ──
  const [orders, setOrders] = useState<POHeader[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const pageSize = 10

  // Filter Bar controls (Screen 1)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDept, setFilterDept] = useState("ALL")
  const [filterStatus, setFilterStatus] = useState("ALL") // ALL, A, I
  const [filterDocCode, setFilterDocCode] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")
  const [filterSearch, setFilterSearch] = useState("")

  // ── Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [departments, setDepartments] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])

  // ── Screen 2: Form & Order Detail State ──
  const [orderNo, setOrderNo] = useState("")
  const [poType, setPoType] = useState<"Y" | "N">("N") // Y = Car, N = Other
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [deptCode, setDeptCode] = useState("01")
  const [poDate, setPoDate] = useState("22/09/26")
  const [orderStatus, setOrderStatus] = useState("A")

  // Vendor & Delivery
  const [vendorCode, setVendorCode] = useState("")
  const [vendorName, setVendorName] = useState("")
  const [vendorAddress1, setVendorAddress1] = useState("")
  const [vendorAddress2, setVendorAddress2] = useState("")
  const [taxBranchLine, setTaxBranchLine] = useState("")
  const [changwat, setChangwat] = useState("00")
  const [creditTerm, setCreditTerm] = useState(30)
  const [warehouse, setWarehouse] = useState("W00")
  const [vatFlag, setVatFlag] = useState("Y")
  const [orderType, setOrderType] = useState("P")
  const [reqNo, setReqNo] = useState("")
  const [shipToBranch, setShipToBranch] = useState("00")
  const [noteDesc, setNoteDesc] = useState("")
  const [lineItems, setLineItems] = useState<POLineItem[]>([])

  // Search filter in Tab 2
  const [itemSearchText, setItemSearchText] = useState("")

  // ── Modals State ──
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [targetCancelOrder, setTargetCancelOrder] = useState<POHeader | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printPOData, setPrintPOData] = useState<any>(null)

  // ── Initial Load of Lookups ──
  useEffect(() => {
    const fetchLookups = async () => {
      try {
        const [cRes, bRes, dRes, wRes] = await Promise.all([
          fetch(`${API_BASE}/api/purchasing/lookups/companies`),
          fetch(`${API_BASE}/api/purchasing/lookups/branches`),
          fetch(`${API_BASE}/api/purchasing/lookups/departments`),
          fetch(`${API_BASE}/api/purchasing/lookups/warehouses`)
        ])
        if (cRes.ok) setCompanies(await cRes.json())
        if (bRes.ok) setBranches(await bRes.json())
        if (dRes.ok) setDepartments(await dRes.json())
        if (wRes.ok) setWarehouses(await wRes.json())
      } catch (e) {
        console.error("Failed to load lookups", e)
      }
    }
    fetchLookups()
  }, [])

  // ── Fetch Orders List (Screen 1) ──
  const fetchOrders = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterCompany) params.append("company_code", filterCompany)
      if (filterBranch) params.append("branch_code", filterBranch)
      if (filterDept && filterDept !== "ALL") params.append("dept_code", filterDept)
      if (filterDocCode && filterDocCode !== "ALL") params.append("doc_code", filterDocCode)
      if (filterStatus && filterStatus !== "ALL") params.append("status", filterStatus)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", String(pageSize))
      params.append("offset", String((page - 1) * pageSize))

      const res = await fetch(`${API_BASE}/api/purchasing/apm120/orders?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setOrders(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmountSum(data.total_amount_sum || 0)
        if (data.items && data.items.length > 0) {
          setSelectedOrderNo(data.items[0].order_no)
        } else {
          setSelectedOrderNo(null)
        }
      }
    } catch (e) {
      console.error("Failed to fetch orders", e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOrders()
  }, [page, filterCompany, filterBranch, filterDept, filterDocCode, filterStatus, filterDateFrom, filterDateTo])

  // ── Open Screen 2 to View/Reprint/Cancel Detail ──
  const handleOpenOrderDetail = async (targetOrderNo: number | string) => {
    if (!targetOrderNo || targetOrderNo === "undefined") return
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm120/orders/${targetOrderNo}`)
      if (res.ok) {
        const data = await res.json()
        setActiveTab("vendor")
        setOrderNo(String(data.header.order_no || targetOrderNo))
        setPoDate(data.header.order_date_formatted || "22/09/26")
        setCompanyCode(data.header.company_code || "99")
        setBranchCode(data.header.branch_code || "00")
        setDeptCode(data.header.dept_code || "01")
        setWarehouse(data.header.warehouse_code || "W00")
        setCreditTerm(Number(data.header.credit_term || 30))
        setVatFlag((data.header.vat_flag || "Y").toUpperCase() === "N" ? "N" : "Y")
        setOrderType(data.header.order_type || "P")
        setReqNo(data.header.req_no || "")
        setShipToBranch(data.header.ship_to_branch || "00")
        setChangwat(data.header.changwat_code || "00")
        setOrderStatus(data.header.STSOT3 || "A")
        setNoteDesc([data.header.desc1, data.header.desc2, data.header.desc3].filter(Boolean).join("\n"))

        // Vendor details
        setVendorCode(data.header.vendor_code || "")
        setVendorName(data.header.vendor_name || "")
        setVendorAddress1(data.header.vendor_address1 || "")
        setVendorAddress2(data.header.vendor_address2 || "")
        setTaxBranchLine(data.header.full_tax_branch_line || "สำนักงานใหญ่")

        // PO type based on doc_code
        if (data.header.doc_code === "501") {
          setPoType("Y")
        } else {
          setPoType("N")
        }

        // Lines (AS/400 format)
        const rawLines = data.lines || []
        const lines: POLineItem[] = rawLines.map((l: any, idx: number) => {
          const q1 = Number(l.qty1 !== undefined ? l.qty1 : (l.order_qty || 1))
          const q2 = Number(l.qty2 || 0)
          const u1 = Number(l.unit_cost1 !== undefined ? l.unit_cost1 : (l.unit_price || 0))
          const u2 = Number(l.unit_cost2 || 0)
          const amt = (q1 * u1 + q2 * u2 > 0) ? Math.round(((q1 * u1) + (q2 * u2)) * 100) / 100 : Number(l.amount || 0)
          const iCode = (l.item_code || l.product_code || "").trim()
          const iName = (l.item_name || l.product_name || iCode).trim()
          const noteVal = (l.note || "").trim()
          return {
            seq_no: Number(l.seq_no || idx + 1),
            item_code: iCode,
            item_name: iName,
            color_code: (l.color_code || "").trim(),
            chassis_no: (l.frame_no || l.chassis_no || "").trim(),
            engine_no: (l.engine_no || "").trim(),
            qty1: q1,
            qty2: q2,
            unit_cost1: u1,
            unit_cost2: u2,
            note: noteVal,
            amount: amt,
            status: l.status || "A",
          }
        })
        setLineItems(lines)

        setViewMode("detail")
      } else {
        alert("ไม่สามารถดึงข้อมูลใบสั่งซื้อนี้ได้")
      }
    } catch (e) {
      console.error("Failed to load order detail", e)
      alert("เกิดข้อผิดพลาดในการโหลดข้อมูลใบสั่งซื้อ")
    } finally {
      setLoading(false)
    }
  }

  // ── Calculation of Totals (Active items only) ──
  const activeLineItems = useMemo(() => {
    return orderStatus === "I" ? [] : lineItems.filter(item => (item.status || "A") !== "I")
  }, [lineItems, orderStatus])

  const subTotal = useMemo(() => {
    return activeLineItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  }, [activeLineItems])

  const totalDiscount = 0.00
  const netBeforeVat = subTotal - totalDiscount
  const vatAmount = useMemo(() => {
    return vatFlag === "Y" && netBeforeVat > 0 ? Math.round(netBeforeVat * 0.07 * 100) / 100 : 0.00
  }, [netBeforeVat, vatFlag])
  const grandTotal = Math.round((netBeforeVat + vatAmount) * 100) / 100

  // ── Handle Action: Reprint PO (Enter) ──
  const handleReprintOrder = (targetPO?: POHeader) => {
    if (viewMode === "list") {
      const poToPrint = targetPO || orders.find(o => o.order_no === selectedOrderNo)
      if (!poToPrint) {
        alert("กรุณาเลือกใบสั่งซื้อที่ต้องการพิมพ์ซ้ำ")
        return
      }
      // Load and print
      fetch(`${API_BASE}/api/purchasing/apm120/orders/${poToPrint.order_no}`)
        .then(r => r.json())
        .then(data => {
          const rawLines = data.lines || []
          const isHdrCancelled = (data.header?.status || data.header?.STSOT3 || poToPrint.status) === "I"
          // Filter out cancelled lines: if PO is cancelled or lines are cancelled
          const activeRawLines = isHdrCancelled
            ? []
            : rawLines.filter((l: any) => (l.status || "A") !== "I")

          const lines = activeRawLines.map((l: any, idx: number) => {
            const q1 = Number(l.qty1 !== undefined ? l.qty1 : 1)
            const q2 = Number(l.qty2 !== undefined ? l.qty2 : 0)
            const u1 = Number(l.unit_cost1 !== undefined ? l.unit_cost1 : 0)
            const u2 = Number(l.unit_cost2 !== undefined ? l.unit_cost2 : 0)
            const amt = Number(l.amount || (q1 * u1 + q2 * u2) || 0)
            return {
              seq_no: idx + 1,
              item_code: (l.item_code || "").trim(),
              item_name: (l.item_name || l.note || "สินค้าทั่วไป").trim(),
              note: (l.note || "").trim(),
              qty1: q1,
              qty2: q2,
              unit_cost1: u1,
              unit_cost2: u2,
              amount: amt,
              chassis_no: (l.frame_no || l.chassis_no || "").trim(),
              engine_no: (l.engine_no || "").trim(),
              color_code: (l.color_code || "").trim()
            }
          })
          const sTot = lines.reduce((sum: number, it: any) => sum + it.amount, 0)
          const isVat = (data.header?.vat_flag || "Y") === "Y"
          const vat = isVat && sTot > 0 ? Math.round(sTot * 0.07 * 100) / 100 : 0
          const gTot = Math.round((sTot + vat) * 100) / 100
          const noteText = [data.header?.desc1, data.header?.desc2, data.header?.desc3].filter(Boolean).join("\n")

          setPrintPOData({
            order_no: data.header?.order_no || poToPrint.order_no,
            order_date: data.header?.order_date_formatted || poToPrint.order_date_formatted,
            vendor_code: (data.header?.vendor_code || poToPrint.vendor_code || "").trim(),
            vendor_name: (data.header?.vendor_name || poToPrint.vendor_name || "").trim(),
            tax_branch: data.header?.full_tax_branch_line || "สำนักงานใหญ่ / 0105517012921",
            address: `${data.header?.vendor_address1 || ""} ${data.header?.vendor_address2 || ""}`.trim() || "-",
            dept_name: data.header?.dept_name || poToPrint.dept_name || `แผนก ${data.header?.dept_code || "01"}`,
            credit_term: data.header?.credit_term || poToPrint.credit_term || 30,
            items: lines,
            note_desc: noteText,
            subtotal: sTot,
            discount: 0,
            vat: vat,
            grand_total: gTot,
            th_baht: thaiBahtText(gTot)
          })
          setPrintModalOpen(true)
        })
        .catch(e => {
          console.error("Print error", e)
          alert("เกิดข้อผิดพลาดในการโหลดข้อมูลพิมพ์ใบสั่งซื้อ")
        })
    } else {
      // Screen 2
      const isHdrCancelled = orderStatus === "I"
      const activeItems = isHdrCancelled ? [] : lineItems.filter((it: any) => (it.status || "A") !== "I")
      const sTot = activeItems.reduce((sum: number, it: any) => sum + (Number(it.amount) || 0), 0)
      const vat = vatFlag === "Y" && sTot > 0 ? Math.round(sTot * 0.07 * 100) / 100 : 0.00
      const gTot = Math.round((sTot + vat) * 100) / 100

      setPrintPOData({
        order_no: Number(orderNo),
        order_date: poDate,
        vendor_code: vendorCode,
        vendor_name: vendorName,
        tax_branch: taxBranchLine,
        address: `${vendorAddress1} ${vendorAddress2}`.trim() || "-",
        dept_name: departments.find(d => d.code === deptCode)?.name || `แผนก ${deptCode}`,
        credit_term: creditTerm,
        items: activeItems,
        note_desc: noteDesc,
        subtotal: sTot,
        discount: totalDiscount,
        vat: vat,
        grand_total: gTot,
        th_baht: thaiBahtText(gTot)
      })
      setPrintModalOpen(true)
    }
  }

  // ── Handle Action: Cancel Order (F4) ──
  const handleOpenCancelDialog = (targetPO?: POHeader) => {
    if (viewMode === "list") {
      const poToCancel = targetPO || orders.find(o => o.order_no === selectedOrderNo)
      if (!poToCancel) {
        alert("กรุณาเลือกใบสั่งซื้อที่ต้องการยกเลิก")
        return
      }
      if (poToCancel.status === "I") {
        alert(`ใบสั่งซื้อ #${poToCancel.order_no} ได้ถูกยกเลิกไปแล้ว`)
        return
      }
      setTargetCancelOrder(poToCancel)
      setCancelModalOpen(true)
    } else {
      // Screen 2
      if (orderStatus === "I") {
        alert(`ใบสั่งซื้อ #${orderNo} ได้ถูกยกเลิกไปแล้ว`)
        return
      }
      setTargetCancelOrder({
        order_no: Number(orderNo),
        order_date_formatted: poDate,
        vendor_name: vendorName,
        total_amount: grandTotal,
        status: orderStatus
      } as POHeader)
      setCancelModalOpen(true)
    }
  }

  const handleConfirmCancelOrder = async () => {
    if (!targetCancelOrder) return
    setCancelling(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm120/orders/${targetCancelOrder.order_no}/cancel`, {
        method: "POST"
      })
      if (res.ok) {
        const result = await res.json()
        alert(result.message || `ยกเลิกใบสั่งซื้อ #${targetCancelOrder.order_no} เรียบร้อยแล้ว`)
        setCancelModalOpen(false)
        setTargetCancelOrder(null)
        if (viewMode === "detail") {
          setOrderStatus("I")
        }
        fetchOrders()
      } else {
        const err = await res.json()
        alert(`เกิดข้อผิดพลาดในการยกเลิก: ${err.detail || "ไม่สามารถยกเลิกได้"}`)
      }
    } catch (e) {
      console.error("Cancel error", e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setCancelling(false)
    }
  }

  // ── Global Keyboard Shortcuts (F3, F12, F4, Enter) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F3: Exit to /purchasing or back to list
      if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      }
      // F12: Cancel / Return to list
      if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          fetchOrders()
        }
      }
      // F4: Cancel selected PO
      if (e.key === "F4") {
        e.preventDefault()
        handleOpenCancelDialog()
      }
      // Enter in list view: Open detail
      if (e.key === "Enter" && viewMode === "list" && selectedOrderNo && !cancelModalOpen && !printModalOpen) {
        e.preventDefault()
        handleOpenOrderDetail(selectedOrderNo)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedOrderNo, router, cancelModalOpen, printModalOpen, orderStatus, orderNo])

  // Filtered line items by search box in Tab 2
  const displayedLineItems = useMemo(() => {
    if (!itemSearchText.trim()) return lineItems
    const t = itemSearchText.trim().toLowerCase()
    return lineItems.filter(it =>
      it.item_code.toLowerCase().includes(t) ||
      (it.item_name || "").toLowerCase().includes(t) ||
      (it.note || "").toLowerCase().includes(t) ||
      (it.chassis_no || "").toLowerCase().includes(t) ||
      (it.engine_no || "").toLowerCase().includes(t) ||
      (it.color_code || "").toLowerCase().includes(t)
    )
  }, [lineItems, itemSearchText])

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-200">

      {/* ========================================================================= */}
      {/* SCREEN 1: ผังงาน-พิมพ์ใหม่หรือยกเลิกใบสั่งซื้อสินค้า (List / Workflow)       */}
      {/* ========================================================================= */}
      {viewMode === "list" && (
        <div className="p-4 flex flex-col gap-3 max-w-[1600px] mx-auto w-full">

          {/* Section 1: Title Header Bar (Rule 10: No top-left back button) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  ผังงาน-ยกเลิกหรือพิมพ์ใบสั่งซื้อ
                </h1>
                <span className="text-xs text-slate-500 font-mono">[APM120]</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                type="button"
                onClick={fetchOrders}
                variant="outline"
                className="text-xs h-8 px-3 flex items-center gap-1 border-slate-300"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>รีเฟรช (F12)</span>
              </Button>
            </div>
          </div>

          {/* Section 2: Filter Bar (ยุบจอ SCRR01, SCRN00, SCRN01 เข้ามาไว้ที่นี่) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-8 gap-3 items-end text-xs">
              
              {/* บริษัท */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">บริษัท:</label>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1); }}
                  className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
                >
                  {companies.map(c => (
                    <option key={c.code} value={c.code}>{c.code} {c.name}</option>
                  ))}
                </select>
              </div>

              {/* สาขา */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">สาขา:</label>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1); }}
                  className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
                >
                  {branches.map(b => (
                    <option key={b.code} value={b.code}>{b.code} {b.name}</option>
                  ))}
                </select>
              </div>

              {/* แผนก */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">แผนก:</label>
                <select
                  value={filterDept}
                  onChange={(e) => { setFilterDept(e.target.value); setPage(1); }}
                  className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
                >
                  <option value="ALL">-- ทุกแผนก --</option>
                  {departments.map(d => (
                    <option key={d.code} value={d.code}>{d.code} {d.name}</option>
                  ))}
                </select>
              </div>

              {/* ประเภทใบสั่งซื้อ */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">ประเภทใบสั่งซื้อ:</label>
                <select
                  value={filterDocCode}
                  onChange={(e) => { setFilterDocCode(e.target.value); setPage(1); }}
                  className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
                >
                  <option value="ALL">-- ทุกประเภท (501 - 504) --</option>
                  <option value="501">501 เอกสารใบสั่งซื้อ (รถยนต์)</option>
                  <option value="502">502 เอกสารใบสั่งซื้อ(ทั่วไป)</option>
                  <option value="503">503 การติดตั้งของแถม</option>
                  <option value="504">504 แคมเปญ TIS</option>
                </select>
              </div>

              {/* สถานะเอกสาร (Active / Cancelled) */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">สถานะเอกสาร:</label>
                <select
                  value={filterStatus}
                  onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}
                  className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800 font-medium"
                >
                  <option value="ALL">-- ทุกสถานะ --</option>
                  <option value="A">ปกติ (Active)</option>
                  <option value="I">ยกเลิก (Inactive)</option>
                </select>
              </div>

              {/* จากวันที่ */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">จากวันที่:</label>
                <AS400DatePicker
                  value={filterDateFrom}
                  onChange={(val) => { setFilterDateFrom(val); setPage(1); }}
                  className="h-8 text-xs"
                />
              </div>

              {/* ถึงวันที่ */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">ถึงวันที่:</label>
                <AS400DatePicker
                  value={filterDateTo}
                  onChange={(val) => { setFilterDateTo(val); setPage(1); }}
                  className="h-8 text-xs"
                />
              </div>

              {/* ค้นหา */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">ค้นหาเลขที่/ผู้ขาย:</label>
                <div className="relative">
                  <Input
                    value={filterSearch}
                    onChange={(e) => { setFilterSearch(e.target.value); setPage(1); }}
                    onKeyDown={(e) => e.key === "Enter" && fetchOrders()}
                    className="h-8 text-xs pl-7 bg-white dark:bg-slate-800 border-slate-300"
                  />
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5" />
                </div>
              </div>

            </div>
          </div>

          {/* Section 3: Data Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                  <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="w-12 text-center">ลำดับ</TableHead>
                    <TableHead className="w-24 text-center">สถานะ</TableHead>
                    <TableHead className="w-28 text-center">เลขที่ใบสั่งซื้อ</TableHead>
                    <TableHead className="w-24 text-center">วันที่</TableHead>
                    <TableHead className="w-32">แผนก</TableHead>
                    <TableHead className="w-24 text-center">รหัสผู้ขาย</TableHead>
                    <TableHead className="min-w-[200px]">ชื่อผู้แทนจำหน่าย</TableHead>
                    <TableHead className="w-20 text-center">คลัง</TableHead>
                    <TableHead className="w-24 text-right">ก่อนภาษี</TableHead>
                    <TableHead className="w-24 text-right">หลังภาษี</TableHead>
                    <TableHead className="w-40 text-center">การจัดการ</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={11} className="text-center py-10 text-slate-500">
                        กำลังโหลดข้อมูลใบสั่งซื้อ...
                      </TableCell>
                    </TableRow>
                  ) : orders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={11} className="text-center py-10 text-slate-500">
                        ไม่พบข้อมูลใบสั่งซื้อตามเงื่อนไขที่ระบุ
                      </TableCell>
                    </TableRow>
                  ) : (
                    orders.map((po, index) => {
                      const isSelected = selectedOrderNo === po.order_no
                      const isCancelled = po.status === "I"
                      return (
                        <TableRow
                          key={po.order_no}
                          onClick={() => setSelectedOrderNo(po.order_no)}
                          onDoubleClick={() => handleOpenOrderDetail(po.order_no)}
                          className={`cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800/60 ${
                            isSelected
                              ? "bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/50"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          } ${isCancelled ? "opacity-75 bg-slate-50/40" : ""}`}
                        >
                          <TableCell className="text-center font-mono text-slate-500">
                            {(page - 1) * pageSize + index + 1}
                          </TableCell>

                          {/* สถานะ */}
                          <TableCell className="text-center">
                            {isCancelled ? (
                              <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100">
                                ยกเลิก
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300">
                                ปกติ
                              </Badge>
                            )}
                          </TableCell>

                          <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                            {po.order_no}
                          </TableCell>

                          <TableCell className="text-center font-mono">
                            {po.order_date_formatted}
                          </TableCell>

                          <TableCell className="truncate max-w-[140px]" title={po.dept_name}>
                            {po.dept_name}
                          </TableCell>

                          <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                            {po.vendor_code}
                          </TableCell>

                          <TableCell className="truncate max-w-[220px] font-medium" title={po.vendor_name}>
                            {po.vendor_name}
                          </TableCell>

                          <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                            {po.warehouse_code}
                          </TableCell>

                          <TableCell className="text-right font-mono font-medium text-slate-800 dark:text-slate-200">
                            {formatCurrency(
                              po.amount_before_vat !== undefined
                                ? po.amount_before_vat
                                : (po.vat_flag === "I"
                                    ? Math.round((po.total_amount - (po.total_amount * 7 / 107)) * 100) / 100
                                    : po.total_amount)
                            )}
                          </TableCell>

                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                            {formatCurrency(
                              po.amount_after_vat !== undefined
                                ? po.amount_after_vat
                                : (po.vat_flag === "N"
                                    ? po.total_amount
                                    : po.vat_flag === "I"
                                    ? po.total_amount
                                    : Math.round((po.total_amount * 1.07) * 100) / 100)
                            )}
                          </TableCell>

                          {/* Action Buttons */}
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="พิมพ์ซ้ำ (Reprint)"
                                onClick={() => handleReprintOrder(po)}
                                className="h-6 px-2 text-[11px] text-blue-600 border-blue-200 hover:bg-blue-50 flex items-center gap-1"
                              >
                                <Printer className="w-3 h-3" />
                                <span>พิมพ์ซ้ำ</span>
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="ขอยกเลิก (F4)"
                                disabled={isCancelled}
                                onClick={() => handleOpenCancelDialog(po)}
                                className={`h-6 px-2 text-[11px] flex items-center gap-1 ${
                                  isCancelled
                                    ? "text-slate-400 border-slate-200 cursor-not-allowed"
                                    : "text-rose-600 border-rose-200 hover:bg-rose-50"
                                }`}
                              >
                                <XCircle className="w-3 h-3" />
                                <span>ยกเลิก</span>
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                title="ดูรายละเอียด"
                                onClick={() => handleOpenOrderDetail(po.order_no)}
                                className="h-6 w-6 p-0 text-slate-600 hover:text-slate-900"
                              >
                                <Eye className="w-3.5 h-3.5" />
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

            {/* Pagination Controls */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-slate-600 dark:text-slate-400">
                แสดง {orders.length} จากทั้งหมด <span className="font-bold text-slate-900 dark:text-slate-100">{totalCount}</span> รายการ
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  className="h-7 text-xs border-slate-300"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>ก่อนหน้า</span>
                </Button>
                <span className="px-2 font-medium font-mono text-slate-700 dark:text-slate-300">
                  หน้า {page} / {Math.ceil(totalCount / pageSize) || 1}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= Math.ceil(totalCount / pageSize)}
                  onClick={() => setPage(p => p + 1)}
                  className="h-7 text-xs border-slate-300"
                >
                  <span>ถัดไป</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>

          {/* Section 4: Sticky Footer Bar (ตามกฎ AGENTS.md Rule 10) */}
          <div className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-md px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4">
              <span className="text-slate-600 dark:text-slate-400">
                ยอดเงินรวมทั้งหมด: <span className="font-mono font-bold text-blue-700 dark:text-blue-400 text-sm">{formatCurrency(totalAmountSum)}</span> บาท
              </span>
              <span className="text-slate-400">|</span>
              <span className="text-slate-500 text-[11px] font-mono">
                [Enter] ดูรายละเอียด | [F4] ขอยกเลิก | [F12] รีเฟรช
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => selectedOrderNo && handleOpenOrderDetail(selectedOrderNo)}
                disabled={!selectedOrderNo}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 font-medium shadow-sm"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>ดูรายละเอียด (Enter)</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => router.push("/purchasing")}
                className="border-slate-300 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium h-8 px-4 text-xs"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* SCREEN 2: หน้ารายละเอียดเพื่อพิมพ์ซ้ำหรือยกเลิก (Detail & Action Screen)   */}
      {/* ========================================================================= */}
      {viewMode === "detail" && (
        <div className="p-4 flex flex-col gap-3 max-w-[1600px] mx-auto w-full">

          {/* Section 1: Header Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 border-slate-300 font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับหน้าผังงาน</span>
              </Button>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>รายละเอียดใบสั่งซื้อ #{orderNo}</span>
                <span className="text-xs text-slate-500 font-mono">[APM120]</span>
                {orderStatus === "I" ? (
                  <Badge variant="destructive" className="text-xs bg-rose-100 text-rose-800 border-rose-300">
                    ยกเลิก
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-700 border-emerald-300">
                    ปกติ (Active)
                  </Badge>
                )}
              </h1>
            </div>

            {/* Actions: Reprint & Cancel */}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => handleReprintOrder()}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 h-8 flex items-center gap-1.5 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์ใบสั่งซื้อ (Enter)</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={orderStatus === "I"}
                onClick={() => handleOpenCancelDialog()}
                className={`text-xs h-8 px-4 flex items-center gap-1.5 font-bold ${
                  orderStatus === "I"
                    ? "text-slate-400 border-slate-200 cursor-not-allowed"
                    : "text-rose-600 border-rose-300 hover:bg-rose-50"
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>ขอยกเลิกใบสั่งซื้อ (F4)</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="text-xs h-8 px-4 border-slate-300 text-slate-600"
              >
                กลับ (F12)
              </Button>
            </div>
          </div>

          {/* Section 2: Form Header Fields (เหมือน APM110) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-xs">
              
              {/* ประเภทใบสั่งซื้อ */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">ประเภทใบสั่งซื้อ</label>
                <Input
                  disabled
                  value={poType === "Y" ? "501 - รถยนต์ (Car)" : "502 - ทั่วไป (Other)"}
                  className="h-8 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border-slate-300"
                />
              </div>

              {/* ประจำเดือน */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">ประจำเดือน (MM/YY)</label>
                <Input
                  disabled
                  value="09/26"
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 font-mono text-center"
                />
              </div>

              {/* บริษัท */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">บริษัท</label>
                <Input
                  disabled
                  value={`${companyCode} ${companies.find(c => c.code === companyCode)?.name || ""}`}
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 truncate"
                />
              </div>

              {/* สาขา */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">สาขา</label>
                <Input
                  disabled
                  value={`${branchCode} ${branches.find(b => b.code === branchCode)?.name || ""}`}
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 truncate"
                />
              </div>

              {/* เลขที่เอกสาร */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">เลขที่เอกสาร</label>
                <Input
                  disabled
                  value={orderNo}
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300"
                />
              </div>

              {/* วันที่ */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">วันที่ (DD/MM/YY)</label>
                <Input
                  disabled
                  value={poDate}
                  className="h-8 text-xs font-mono bg-slate-50 dark:bg-slate-800 border-slate-300"
                />
              </div>

            </div>
          </div>

          {/* Section 3: 2-Tab Navigation (แท็บ 1: ข้อมูลผู้ขาย, แท็บ 2: รายการสินค้า) */}
          <div className="flex items-center gap-1 border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-t px-2 pt-2 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab("vendor")}
              className={`flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-t border-t border-l border-r transition-all ${
                activeTab === "vendor"
                  ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border-slate-300 dark:border-slate-700 border-b-white dark:border-b-slate-900 shadow-sm"
                  : "bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>1. ข้อมูลผู้ขายและเงื่อนไขทางการค้า</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("items")}
              className={`flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-t border-t border-l border-r transition-all ${
                activeTab === "items"
                  ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border-slate-300 dark:border-slate-700 border-b-white dark:border-b-slate-900 shadow-sm"
                  : "bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <ShoppingCart className="w-4 h-4" />
              <span>2. รายการสินค้าในใบสั่งซื้อ</span>
              <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0">
                {lineItems.length}
              </Badge>
            </button>
          </div>

          {/* ── TAB 1 CONTENT: ข้อมูลผู้ขายและเงื่อนไข ── */}
          {activeTab === "vendor" && (
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-b shadow-sm p-4">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
                
                {/* Column 1: ข้อมูลผู้ขาย */}
                <div className="flex flex-col gap-3">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 border-b pb-1 text-sm flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    <span>ข้อมูลตัวแทนจำหน่าย / เจ้าหนี้</span>
                  </h3>

                  <div className="flex flex-col gap-1">
                    <label className="text-slate-600 dark:text-slate-400">รหัสตัวแทนจำหน่าย</label>
                    <Input
                      disabled
                      value={vendorCode}
                      className="h-8 font-mono font-bold bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-slate-600 dark:text-slate-400">ชื่อ</label>
                    <Input
                      disabled
                      value={vendorName}
                      className="h-8 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-slate-600 dark:text-slate-400">ที่อยู่</label>
                    <Input
                      disabled
                      value={vendorAddress1}
                      className="h-8 bg-slate-50 dark:bg-slate-800 mb-1"
                    />
                    <Input
                      disabled
                      value={vendorAddress2}
                      className="h-8 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-slate-600 dark:text-slate-400">สาขา / เลขผู้เสียภาษี</label>
                    <Input
                      disabled
                      value={taxBranchLine}
                      className="h-8 bg-slate-50 dark:bg-slate-800 font-mono text-red-700 dark:text-red-400"
                    />
                  </div>
                </div>

                {/* Column 2: เงื่อนไขทางการค้า */}
                <div className="flex flex-col gap-3">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 border-b pb-1 text-sm">
                    เงื่อนไขทางการค้าและการจัดส่ง
                  </h3>

                  <div className="flex flex-col gap-1">
                    <label className="text-slate-600 dark:text-slate-400">แผนก</label>
                    <Input
                      disabled
                      value={`${deptCode} ${departments.find(d => d.code === deptCode)?.name || ""}`}
                      className="h-8 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-slate-600 dark:text-slate-400">เงื่อนไขชำระเงิน (วัน)</label>
                    <Input
                      disabled
                      value={creditTerm}
                      className="h-8 font-mono bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-slate-600 dark:text-slate-400">คลังสินค้า</label>
                    <Input
                      disabled
                      value={`${warehouse} ${warehouses.find(w => w.code === warehouse)?.name || ""}`}
                      className="h-8 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-slate-600 dark:text-slate-400">ภาษีมูลค่าเพิ่ม</label>
                    <Input
                      disabled
                      value={vatFlag === "Y" ? "Y - มีภาษีมูลค่าเพิ่ม (VAT 7%)" : "N - ไม่มีภาษีมูลค่าเพิ่ม"}
                      className="h-8 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                </div>

                {/* Column 3: หมายเหตุ (Note Description) */}
                <div className="flex flex-col gap-3">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 border-b pb-1 text-sm">
                    หมายเหตุ (Note Description)
                  </h3>
                  <textarea
                    disabled
                    value={noteDesc}
                    rows={8}
                    className="w-full text-xs p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 resize-none font-sans"
                  />
                  <Button
                    type="button"
                    onClick={() => setActiveTab("items")}
                    className="mt-auto bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-8"
                  >
                    ไปยังแท็บรายการสินค้า →
                  </Button>
                </div>

              </div>
            </div>
          )}

          {/* ── TAB 2 CONTENT: ตารางรายการสินค้า (12 Columns Standard) ── */}
          {activeTab === "items" && (
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-b shadow-sm overflow-hidden flex flex-col">
              
              {/* Top info bar */}
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    ตารางรายการสินค้า
                  </span>
                  <Badge variant="secondary" className="font-mono text-xs">
                    {lineItems.length} รายการ
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-slate-600 dark:text-slate-400">ค้นหา:</span>
                  <Input
                    value={itemSearchText}
                    onChange={(e) => setItemSearchText(e.target.value)}
                    className="h-7 text-xs w-48 bg-white dark:bg-slate-900 border-slate-300"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <Table className="w-full">
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="w-8 text-center px-0.5 py-1.5 text-[11px]">ลำดับ</TableHead>
                      <TableHead className="w-20 text-center px-1 py-1.5 text-[11px]">รหัสสินค้า</TableHead>
                      <TableHead className="w-28 text-left px-1.5 py-1.5 text-[11px]">ชื่อสินค้า</TableHead>
                      <TableHead className="w-12 text-center px-0.5 py-1.5 text-[11px]">รหัสสี</TableHead>
                      <TableHead className="w-40 text-center px-1 py-1.5 text-[11px]">คัสซี / เลขตัวถัง</TableHead>
                      <TableHead className="w-24 text-center px-1 py-1.5 text-[11px]">เลขเครื่อง</TableHead>
                      <TableHead className="w-14 text-right px-0.5 py-1.5 text-[11px]">จำนวน (#1)</TableHead>
                      <TableHead className="w-12 text-right px-0.5 py-1.5 text-[11px]">จำนวน (#2)</TableHead>
                      <TableHead className="w-24 text-right px-1 py-1.5 text-[11px]">ราคา/หน่วย (#1)</TableHead>
                      <TableHead className="w-14 text-right px-0.5 py-1.5 text-[11px]">ราคา (#2)</TableHead>
                      <TableHead className="w-24 text-right px-1.5 py-1.5 text-[11px]">จำนวนเงิน (บาท)</TableHead>
                      <TableHead className="w-28 text-left px-1.5 py-1.5 text-[11px]">คำอธิบายรายการ</TableHead>
                      <TableHead className="w-14 text-center px-1 py-1.5 text-[11px]">สถานะ</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {displayedLineItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={13} className="text-center py-10 text-slate-500">
                          ไม่พบรายการสินค้า
                        </TableCell>
                      </TableRow>
                    ) : (
                      displayedLineItems.map((item) => (
                        <TableRow key={item.seq_no} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/50">
                          {/* 1. ลำดับ */}
                          <TableCell className="text-center font-mono font-medium text-slate-600 dark:text-slate-400 px-0.5 py-1 text-[11px]">
                            {item.seq_no}
                          </TableCell>

                          {/* 2. รหัสสินค้า */}
                          <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 px-1 py-1">
                            {item.item_code}
                          </TableCell>

                          {/* 3. ชื่อสินค้า (Readonly Red) */}
                          <TableCell className="text-left font-bold text-red-700 dark:text-red-400 px-1.5 py-1 truncate max-w-[120px]" title={item.item_name || ""}>
                            {item.item_name || "-"}
                          </TableCell>

                          {/* 4. รหัสสี */}
                          <TableCell className="text-center font-mono px-0.5 py-1">
                            {item.color_code || "-"}
                          </TableCell>

                          {/* 5. คัสซี / เลขตัวถัง (ข้อมูลคงเดิม) */}
                          <TableCell className="text-center font-mono px-1 py-1 text-[11px]">
                            {item.engine_no || "-"}
                          </TableCell>

                          {/* 6. เลขเครื่อง (ข้อมูลคงเดิม) */}
                          <TableCell className="text-center font-mono px-1 py-1 text-[11px]">
                            {item.chassis_no || "-"}
                          </TableCell>

                          {/* 7. จำนวนสั่งซื้อ (#1) */}
                          <TableCell className="text-right font-mono font-bold px-1 py-1">
                            {item.qty1.toLocaleString()}
                          </TableCell>

                          {/* 8. จำนวน (#2) */}
                          <TableCell className="text-right font-mono px-0.5 py-1">
                            {(item.qty2 || 0).toLocaleString()}
                          </TableCell>

                          {/* 9. ราคาต่อหน่วย (#1) */}
                          <TableCell className="text-right font-mono font-bold px-1 py-1">
                            {formatCurrency(item.unit_cost1)}
                          </TableCell>

                          {/* 10. ราคาต่อหน่วย (#2) */}
                          <TableCell className="text-right font-mono px-0.5 py-1">
                            {formatCurrency(item.unit_cost2 || 0)}
                          </TableCell>

                          {/* 11. จำนวนเงิน (บาท) - สลับมาอยู่ก่อนคำอธิบายรายการ */}
                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 px-1.5 py-1 whitespace-nowrap">
                            {formatCurrency(item.amount)}
                          </TableCell>

                          {/* 12. คำอธิบายรายการ - สลับไปต่อท้ายจำนวนเงิน */}
                          <TableCell className="text-left font-medium text-slate-900 dark:text-slate-100 px-1.5 py-1">
                            {item.note || "-"}
                          </TableCell>

                          {/* 13. สถานะ */}
                          <TableCell className="text-center px-1 py-1">
                            {item.status === "I" ? (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0 bg-rose-100 text-rose-800">
                                ยกเลิก
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-700">
                                ปกติ
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Order Totals Summary Card */}
              <div className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 p-4">
                <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                    <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                      ( {thaiBahtText(grandTotal)} )
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full md:w-auto text-xs">
                    <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">รวมยอดเงินก่อนลด</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(subTotal)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">ส่วนลด</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(totalDiscount)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">ภาษีมูลค่าเพิ่ม (7%)</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(vatAmount)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 p-2 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right">
                      <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">รวมเงินทั้งสิ้น</span>
                      <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">
                        {formatCurrency(grandTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* Section 4: Sticky Footer Bar */}
          <div className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-md px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 border-slate-300 font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับหน้าผังงาน</span>
            </Button>

            <div className="text-[11px] text-slate-500 font-mono">
              Entry User : Admin : {poDate} | Status : {orderStatus === "I" ? "ยกเลิก (Inactive)" : "ปกติ (Active)"}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => handleReprintOrder()}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 h-8 flex items-center gap-1.5 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์ใบสั่งซื้อ (Enter)</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={orderStatus === "I"}
                onClick={() => handleOpenCancelDialog()}
                className={`text-xs h-8 px-4 flex items-center gap-1.5 font-bold ${
                  orderStatus === "I"
                    ? "text-slate-400 border-slate-200 cursor-not-allowed"
                    : "text-rose-600 border-rose-300 hover:bg-rose-50"
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>ขอยกเลิก (F4)</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="border-slate-300 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium h-8 px-4 text-xs"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* DIALOG 1: ยืนยันการยกเลิกใบสั่งซื้อ (AS/400 Cancel PO Modal)              */}
      {/* ========================================================================= */}
      <Dialog open={cancelModalOpen} onOpenChange={setCancelModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border-slate-300">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600 font-bold text-base">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>ยืนยันการยกเลิกใบสั่งซื้อ (F4)</span>
            </DialogTitle>
          </DialogHeader>

          {targetCancelOrder && (
            <div className="flex flex-col gap-3 text-xs py-2 text-slate-700 dark:text-slate-300">
              <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded flex flex-col gap-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่ใบสั่งซื้อ:</span>
                  <span className="font-mono font-bold text-rose-700 dark:text-rose-400 text-sm">
                    #{targetCancelOrder.order_no}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่เอกสาร:</span>
                  <span className="font-mono">{targetCancelOrder.order_date_formatted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ผู้แทนจำหน่าย:</span>
                  <span className="font-medium truncate max-w-[220px]">{targetCancelOrder.vendor_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ยอดเงินรวม:</span>
                  <span className="font-mono font-bold">{formatCurrency(targetCancelOrder.total_amount)} บาท</span>
                </div>
              </div>

              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                ท่านต้องการ <strong className="text-rose-600 font-bold">ขอยกเลิกใบสั่งซื้อนี้</strong> ใช่หรือไม่? ระบบจะทำการเปลี่ยนสถานะเอกสารเป็น <strong className="text-slate-900 dark:text-slate-100">Inactive (&apos;I&apos;)</strong> ในระบบ
              </p>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCancelModalOpen(false)}
              className="text-xs border-slate-300"
            >
              ไม่ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmCancelOrder}
              disabled={cancelling}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
            >
              {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบสั่งซื้อ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG 2: หน้าต่างพิมพ์ใบสั่งซื้อ (Reprint PO Modal)                      */}
      {/* ========================================================================= */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-5xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Printer className="w-5 h-5 text-blue-600" />
              <span>พิมพ์เอกสารใบสั่งซื้อ #{printPOData?.order_no}</span>
            </DialogTitle>
          </DialogHeader>

          {printPOData && (
            <div id="printable-po-voucher" className="border border-slate-300 dark:border-slate-700 p-5 rounded bg-white text-slate-900 font-sans text-xs flex flex-col gap-3">
              <div className="flex justify-between items-start border-b pb-2">
                <div>
                  <h3 className="font-bold text-base text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h3>
                  <p className="text-xs text-slate-600">สำนักงานใหญ่ / 0105517012921</p>
                </div>
                <div className="text-right">
                  <span className="text-lg font-bold text-red-700">ใบสั่งซื้อ (Purchasing Order)</span>
                  <p className="font-mono text-xs font-bold">เลขที่: {printPOData.order_no}</p>
                  <p className="font-mono text-xs">วันที่: {printPOData.order_date}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-b pb-2 text-[11px]">
                <div>
                  <p><span className="font-semibold">ผู้ขาย:</span> {printPOData.vendor_code} {printPOData.vendor_name}</p>
                  <p><span className="font-semibold">สาขา/เลขผู้เสียภาษี:</span> {printPOData.tax_branch || "-"}</p>
                  <p><span className="font-semibold">ที่อยู่:</span> {printPOData.address || "-"}</p>
                </div>
                <div className="text-right">
                  <p><span className="font-semibold">แผนก:</span> {printPOData.dept_name || "-"}</p>
                  <p><span className="font-semibold">เงื่อนไขชำระเงิน:</span> {printPOData.credit_term || 0} วัน</p>
                </div>
              </div>

              {/* Items Table - 10 Columns exactly matching Image 1 (Excluding ลำดับ and คำอธิบายรายการ) */}
              <div className="my-1 border border-slate-300 rounded overflow-x-auto">
                <table className="w-full text-[11px] border-collapse min-w-[760px]">
                  <thead className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                    <tr>
                      <th className="py-2 px-2 text-center w-24 border-r border-slate-200">รหัสสินค้า</th>
                      <th className="py-2 px-2 text-left border-r border-slate-200">ชื่อสินค้า</th>
                      <th className="py-2 px-1 text-center w-14 border-r border-slate-200">รหัสสี</th>
                      <th className="py-2 px-2 text-center w-32 border-r border-slate-200">คัสซี / เลขตัวถัง</th>
                      <th className="py-2 px-2 text-center w-28 border-r border-slate-200">เลขเครื่อง</th>
                      <th className="py-2 px-1.5 text-right w-16 border-r border-slate-200">จำนวน (#1)</th>
                      <th className="py-2 px-1.5 text-right w-16 border-r border-slate-200">จำนวน (#2)</th>
                      <th className="py-2 px-2 text-right w-28 border-r border-slate-200">ราคา/หน่วย (#1)</th>
                      <th className="py-2 px-2 text-right w-24 border-r border-slate-200">ราคา (#2)</th>
                      <th className="py-2 px-2 text-right w-28">จำนวนเงิน (บาท)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(printPOData.items || []).map((it: any, idx: number) => {
                      // In lineItems edit form, column 5 (คัสซี / เลขตัวถัง) displays it.engine_no, and column 6 (เลขเครื่อง) displays it.chassis_no
                      const displayChassis = it.engine_no || it.frame_no || "-"
                      const displayEngine = it.chassis_no || "-"

                      return (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-1.5 px-2 text-center font-mono font-bold text-red-700 border-r border-slate-200">{it.item_code}</td>
                          <td className="py-1.5 px-2 font-bold text-slate-800 border-r border-slate-200">{it.item_name}</td>
                          <td className="py-1.5 px-1 text-center font-mono border-r border-slate-200">{it.color_code || "-"}</td>
                          <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200">{displayChassis}</td>
                          <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200">{displayEngine}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono font-bold border-r border-slate-200">{Number(it.qty1 ?? 0)}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono border-r border-slate-200">{Number(it.qty2 ?? 0)}</td>
                          <td className="py-1.5 px-2 text-right font-mono font-bold border-r border-slate-200">{formatCurrency(it.unit_cost1 ?? 0)}</td>
                          <td className="py-1.5 px-2 text-right font-mono border-r border-slate-200">{formatCurrency(it.unit_cost2 ?? 0)}</td>
                          <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900">{formatCurrency(it.amount ?? 0)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Lower Section: Left = หมายเหตุ (Note Description), Right = Summary Totals */}
              <div className="pt-2 border-t flex flex-col sm:flex-row gap-4 justify-between items-start">
                {/* ด้านซ้ายล่าง: หมายเหตุ (Note Description) */}
                <div className="flex-1 w-full border border-slate-300 rounded p-2.5 bg-slate-50 text-[11px] flex flex-col gap-1 min-h-[90px]">
                  <div className="font-bold text-slate-800 border-b border-slate-200 pb-1">
                    หมายเหตุ (Note Description):
                  </div>
                  {printPOData.note_desc ? (
                    <div className="font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {printPOData.note_desc}
                    </div>
                  ) : (
                    <div className="text-slate-400 italic py-1">
                      - ไม่มีข้อความหมายเหตุ -
                    </div>
                  )}
                </div>

                {/* ด้านขวาล่าง: สรุปยอดเงิน */}
                <div className="w-full sm:w-80 text-right flex flex-col gap-1 text-xs border border-slate-300 rounded p-2.5 bg-slate-50">
                  <div className="flex justify-between items-center text-slate-700">
                    <span>รวมยอดเงินก่อนลด:</span>
                    <span className="font-mono font-bold">{formatCurrency(printPOData.subtotal)} บาท</span>
                  </div>
                  {Number(printPOData.discount || 0) > 0 && (
                    <div className="flex justify-between items-center text-emerald-700">
                      <span>ส่วนลด:</span>
                      <span className="font-mono font-bold">-{formatCurrency(printPOData.discount)} บาท</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center text-slate-700">
                    <span>ภาษีมูลค่าเพิ่ม (7%):</span>
                    <span className="font-mono font-bold">{formatCurrency(printPOData.vat)} บาท</span>
                  </div>
                  <div className="flex justify-between items-center text-sm font-bold text-blue-700 border-t border-slate-300 pt-1 mt-0.5">
                    <span>รวมเงินทั้งสิ้น:</span>
                    <span className="font-mono font-black">{formatCurrency(printPOData.grand_total)} บาท</span>
                  </div>
                  <p className="text-[11px] text-slate-600 italic pt-1 text-center bg-white/70 py-0.5 rounded border border-slate-200 mt-1">
                    ( {printPOData.th_baht} )
                  </p>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-6 pt-6 text-center text-[11px] mt-2 border-t">
                <div>
                  <div className="border-b border-dotted border-slate-400 h-6"></div>
                  <p className="mt-1 text-slate-600">ผู้จัดทำ</p>
                </div>
                <div>
                  <div className="border-b border-dotted border-slate-400 h-6"></div>
                  <p className="mt-1 text-slate-600">ผู้ตรวจสอบ</p>
                </div>
                <div>
                  <div className="border-b border-dotted border-slate-400 h-6"></div>
                  <p className="mt-1 text-slate-600">ผู้อนุมัติ</p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex items-center justify-between sm:justify-between w-full">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPrintModalOpen(false)
              }}
              className="text-xs"
            >
              กลับหน้ารายการ
            </Button>
            <Button
              size="sm"
              onClick={() => {
                printElement("printable-po-voucher", `ใบสั่งซื้อ_${printPOData?.order_no}`)
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์เอกสาร</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
