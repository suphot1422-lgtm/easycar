"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, Eye, Printer, ArrowLeft,
  ChevronLeft, ChevronRight, Check, X,
  ShoppingCart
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
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, as400SortCompare, thaiBahtText } from "@/lib/utils"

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
  dept_code: string
  dept_name: string
  vendor_code: string
  vendor_name: string
  warehouse_code: string
  credit_term: number
  total_qty: number
  total_amount: number
  item_count: number
}

interface POLineItem {
  seq_no: number
  item_code: string
  item_name: string
  qty1: number
  qty2: number
  unit_cost1: number
  unit_cost2: number
  amount: number
  status: string
  frame_no?: string
  engine_no?: string
  color_code?: string
  note?: string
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
}

interface ProductItem {
  product_code: string
  name_th: string
  name_en?: string
  unit1?: string
  unit2?: string
  cost1: number
  cost2: number
  price1: number
  price2: number
  default_warehouse?: string
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
}

export default function APM110Page() {
  const router = useRouter()

  // ── Main Page State ──
  const [orders, setOrders] = useState<POHeader[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [docFilter, setDocFilter] = useState("ALL")
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const pageSize = 15

  // ── Lookups State ──
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [departments, setDepartments] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])

  // ── Wizard Modal State ──
  const [wizardOpen, setWizardOpen] = useState(false)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1)
  const [saving, setSaving] = useState(false)

  // ── Step 1 Form: Type & Month ──
  const [poType, setPoType] = useState<"N" | "Y">("N") // N = Other (502), Y = Car (501)
  const [transMonth, setTransMonth] = useState("09/26")
  const [docCode, setDocCode] = useState("502")

  // ── Step 2 Form: Company & Branch ──
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")

  // ── Step 3 Form: Vendor, Dept, Date, PO No ──
  const [poNumber, setPoNumber] = useState<number>(0)
  const [vendorCode, setVendorCode] = useState("")
  const [vendorName, setVendorName] = useState("")
  const [vendorAddress, setVendorAddress] = useState("")
  const [deptCode, setDeptCode] = useState("01")
  const [poDate, setPoDate] = useState("22/09/26")

  // ── Step 4 Form: Terms & Warehouse ──
  const [orderType, setOrderType] = useState("P") // P, T, S, L
  const [reqNo, setReqNo] = useState("")
  const [creditTerm, setCreditTerm] = useState(30)
  const [dueDate, setDueDate] = useState("")
  const [customerCode, setCustomerCode] = useState("")
  const [warehouseCode, setWarehouseCode] = useState("GD1")
  const [shipToCompany, setShipToCompany] = useState("99")
  const [shipToBranch, setShipToBranch] = useState("00")
  const [vatFlag, setVatFlag] = useState("Y")
  const [currencyCode, setCurrencyCode] = useState("BHT")
  const [exchangeRate, setExchangeRate] = useState(1.0)
  const [desc1, setDesc1] = useState("")
  const [desc2, setDesc2] = useState("")
  const [desc3, setDesc3] = useState("")
  const [printLang, setPrintLang] = useState("1")

  // ── Step 5 Form: Subfile Line Items ──
  const [lineItems, setLineItems] = useState<POLineItem[]>([])
  const [itemInputCode, setItemInputCode] = useState("")
  const [itemInputName, setItemInputName] = useState("")
  const [itemInputQty1, setItemInputQty1] = useState<number>(1)
  const [itemInputQty2, setItemInputQty2] = useState<number>(0)
  const [itemInputCost1, setItemInputCost1] = useState<number>(0)
  const [itemInputCost2, setItemInputCost2] = useState<number>(0)
  const [itemInputFrame, setItemInputFrame] = useState("")
  const [itemInputEngine, setItemInputEngine] = useState("")
  const [itemInputColor, setItemInputColor] = useState("")
  const [itemInputNote, setItemInputNote] = useState("")

  // ── Lookups Modals ──
  const [vendorLookupOpen, setVendorLookupOpen] = useState(false)
  const [vendorList, setVendorList] = useState<VendorItem[]>([])
  const [vendorSearchTxt, setVendorSearchTxt] = useState("")

  const [productLookupOpen, setProductLookupOpen] = useState(false)
  const [productList, setProductList] = useState<ProductItem[]>([])
  const [productSearchTxt, setProductSearchTxt] = useState("")

  // ── Print Document Modal ──
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printData, setPrintData] = useState<{ header: any; lines: any[] } | null>(null)

  // ── Fetch Master Lookups ──
  const fetchLookups = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/purchasing/apm110/lookups`)
      if (res.ok) {
        const data = await res.json()
        setCompanies(data.companies || [])
        setBranches(data.branches || [])
        setDepartments(data.departments || [])
        setWarehouses(data.warehouses || [])
      }
    } catch (err) {
      console.error("Failed to fetch lookups", err)
    }
  }

  // ── Fetch Orders List ──
  const fetchOrders = async () => {
    setLoading(true)
    try {
      let url = `${API_BASE}/api/v1/purchasing/apm110/orders?limit=300`
      if (search.trim()) url += `&search=${encodeURIComponent(search.trim())}`
      if (docFilter !== "ALL") url += `&doc_code=${encodeURIComponent(docFilter)}`
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setOrders(data.items || [])
      }
    } catch (err) {
      console.error("Failed to fetch orders", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLookups()
    fetchOrders()
  }, [docFilter])

  // Handle F-keys on keyboard
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" && !wizardOpen && !printModalOpen) {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (printModalOpen) {
          setPrintModalOpen(false)
        } else if (wizardOpen) {
          setWizardOpen(false)
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F5" && !wizardOpen && selectedOrderNo) {
        e.preventDefault()
        handleViewOrder(selectedOrderNo)
      } else if (e.key === "F12" && wizardOpen) {
        e.preventDefault()
        handleStepBack()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [wizardOpen, printModalOpen, selectedOrderNo, currentStep])

  // ── Open Create Wizard ──
  const handleOpenCreate = () => {
    setCurrentStep(1)
    setPoType("N")
    setDocCode("502")
    setTransMonth("09/26")
    setCompanyCode("99")
    setBranchCode("00")
    setVendorCode("")
    setVendorName("")
    setVendorAddress("")
    setDeptCode("01")
    setPoDate("22/09/26")
    setOrderType("P")
    setReqNo("")
    setCreditTerm(30)
    setDueDate("")
    setCustomerCode("")
    setWarehouseCode("GD1")
    setShipToCompany("99")
    setShipToBranch("00")
    setVatFlag("Y")
    setCurrencyCode("BHT")
    setExchangeRate(1.0)
    setDesc1("")
    setDesc2("")
    setDesc3("")
    setPrintLang("1")
    setLineItems([])
    resetItemInput()
    setWizardOpen(true)
  }

  const resetItemInput = () => {
    setItemInputCode("")
    setItemInputName("")
    setItemInputQty1(1)
    setItemInputQty2(0)
    setItemInputCost1(0)
    setItemInputCost2(0)
    setItemInputFrame("")
    setItemInputEngine("")
    setItemInputColor("")
    setItemInputNote("")
  }

  // ── Step Navigation ──
  const handleStep1Submit = async () => {
    const code = poType === "Y" ? "501" : "502"
    setDocCode(code)
    setCurrentStep(2)
  }

  const handleStep2Submit = async () => {
    // Generate next PO Number
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/purchasing/apm110/next-po-number?company_code=${companyCode}&branch_code=${branchCode}&doc_code=${docCode}&trans_month=${transMonth}`
      )
      if (res.ok) {
        const data = await res.json()
        setPoNumber(data.po_number || 90001)
      }
    } catch (err) {
      console.error(err)
      setPoNumber(90001)
    }
    setCurrentStep(3)
  }

  const handleStep3Submit = () => {
    if (!vendorCode.trim()) {
      alert("กรุณาระบุรหัสผู้ขาย (Vendor No.)")
      return
    }
    if (!poDate.trim()) {
      alert("กรุณาระบุวันที่สั่งซื้อ (P.O. Date)")
      return
    }
    setCurrentStep(4)
  }

  const handleStep4Submit = () => {
    setCurrentStep(5)
  }

  const handleStepBack = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => (prev - 1) as any)
    } else {
      setWizardOpen(false)
    }
  }

  // ── Vendor Selection & Lookup ──
  const handleSelectVendor = async (v: VendorItem) => {
    setVendorCode(v.vendor_code)
    setVendorName(v.vendor_name_th)
    const addr = [v.address1, v.address2].filter(Boolean).join(" ")
    setVendorAddress(addr)
    setDesc1(v.vendor_name_th)
    setDesc2(v.address1 || "")
    setDesc3(v.address2 || "")
    setVendorLookupOpen(false)

    // Fetch vendor credit terms for this company and dept
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/purchasing/apm110/vendor-terms?vendor_code=${v.vendor_code}&company_code=${companyCode}&dept_code=${deptCode}`
      )
      if (res.ok) {
        const terms = await res.json()
        setCreditTerm(terms.credit_term || 30)
      }
    } catch (err) {
      console.error(err)
    }
  }

  const openVendorLookup = async () => {
    setVendorLookupOpen(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/purchasing/apm110/vendors?limit=100`)
      if (res.ok) {
        const data = await res.json()
        setVendorList(data)
      }
    } catch (err) {
      console.error(err)
    }
  }

  // ── Product Selection & Lookup ──
  const handleSelectProduct = (p: ProductItem) => {
    setItemInputCode(p.product_code)
    setItemInputName(p.name_th || p.name_en || p.product_code)
    setItemInputCost1(p.cost1 || 0)
    setItemInputCost2(p.cost2 || 0)
    setProductLookupOpen(false)
  }

  const openProductLookup = async () => {
    setProductLookupOpen(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/purchasing/apm110/products?limit=100`)
      if (res.ok) {
        const data = await res.json()
        setProductList(data)
      }
    } catch (err) {
      console.error(err)
    }
  }

  // ── Add Item to Subfile ──
  const handleAddItem = () => {
    if (!itemInputCode.trim()) {
      alert("กรุณาระบุรหัสสินค้า (Prod.Code)")
      return
    }
    if (itemInputQty1 <= 0) {
      alert("กรุณาระบุจำนวนสินค้าให้ถูกต้อง")
      return
    }

    const nextSeq = lineItems.length + 1
    const lineAmt = itemInputQty1 * itemInputCost1

    const newItem: POLineItem = {
      seq_no: nextSeq,
      item_code: itemInputCode.trim(),
      item_name: itemInputName.trim() || itemInputCode.trim(),
      qty1: itemInputQty1,
      qty2: itemInputQty2,
      unit_cost1: itemInputCost1,
      unit_cost2: itemInputCost2,
      amount: lineAmt,
      status: "A",
      frame_no: itemInputFrame.trim(),
      engine_no: itemInputEngine.trim(),
      color_code: itemInputColor.trim(),
      note: itemInputNote.trim(),
    }

    setLineItems([...lineItems, newItem])
    resetItemInput()
  }

  const handleRemoveItem = (idx: number) => {
    const updated = lineItems.filter((_, i) => i !== idx).map((it, i) => ({
      ...it,
      seq_no: i + 1,
    }))
    setLineItems(updated)
  }

  // ── Calculations for Step 6 ──
  const subtotal = useMemo(() => {
    return lineItems.reduce((sum, it) => sum + (it.amount || 0), 0)
  }, [lineItems])

  const vatAmount = useMemo(() => {
    return vatFlag === "Y" ? Math.round(subtotal * 0.07 * 100) / 100 : 0
  }, [subtotal, vatFlag])

  const netTotal = useMemo(() => {
    return subtotal + vatAmount
  }, [subtotal, vatAmount])

  // ── Final Save Order ──
  const handleSaveOrder = async () => {
    if (lineItems.length === 0) {
      alert("กรุณาเพิ่มรายการสินค้าอย่างน้อย 1 รายการก่อนบันทึก")
      return
    }
    setSaving(true)
    try {
      const payload = {
        po_type: poType,
        trans_month: transMonth,
        doc_code: docCode,
        company_code: companyCode,
        branch_code: branchCode,
        order_no: poNumber,
        vendor_code: vendorCode,
        dept_code: deptCode,
        order_date: poDate,
        order_type: orderType,
        req_no: reqNo,
        credit_term: creditTerm,
        due_date: dueDate,
        customer_code: customerCode,
        warehouse_code: warehouseCode,
        ship_to_company: shipToCompany,
        ship_to_branch: shipToBranch,
        vat_flag: vatFlag,
        currency_code: currencyCode,
        exchange_rate: exchangeRate,
        desc1: desc1,
        desc2: desc2,
        desc3: desc3,
        print_lang: printLang,
        items: lineItems,
        total_amount: subtotal,
        vat_amount: vatAmount,
        net_amount: netTotal,
      }

      const res = await fetch(`${API_BASE}/api/v1/purchasing/apm110/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const resp = await res.json()
        alert(`บันทึกใบสั่งซื้อ #${resp.order_no} เรียบร้อยแล้ว!`)
        setWizardOpen(false)
        fetchOrders()
        handleViewOrder(resp.order_no)
      } else {
        const err = await res.json()
        alert(`เกิดข้อผิดพลาด: ${err.detail || "ไม่สามารถบันทึกได้"}`)
      }
    } catch (err) {
      console.error(err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSaving(false)
    }
  }

  // ── View & Print Order ──
  const handleViewOrder = async (orderNo: number) => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/purchasing/apm110/orders/${orderNo}`)
      if (res.ok) {
        const data = await res.json()
        setPrintData(data)
        setPrintModalOpen(true)
      } else {
        alert("ไม่สามารถดึงข้อมูลใบสั่งซื้อนี้ได้")
      }
    } catch (err) {
      console.error(err)
    }
  }

  // ── Cancel Order ──
  const handleCancelOrder = async () => {
    if (!selectedOrderNo) return
    if (!confirm(`คุณต้องการยกเลิกใบสั่งซื้อ #${selectedOrderNo} ใช่หรือไม่?`)) return
    try {
      const res = await fetch(`${API_BASE}/api/v1/purchasing/apm110/orders/${selectedOrderNo}/cancel`, {
        method: "PUT",
      })
      if (res.ok) {
        alert("ยกเลิกใบสั่งซื้อเรียบร้อยแล้ว")
        fetchOrders()
      }
    } catch (err) {
      console.error(err)
    }
  }

  // ── Filtered & Sorted Orders ──
  const filteredOrders = useMemo(() => {
    return [...orders].sort((a, b) => as400SortCompare(String(a.order_no), String(b.order_no)))
  }, [orders])

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredOrders.slice(start, start + pageSize)
  }, [filteredOrders, page])

  const grandTotalSpend = useMemo(() => {
    return orders.reduce((sum, o) => sum + (o.total_amount || 0), 0)
  }, [orders])

  const getCompanyName = (code: string) => {
    const found = companies.find((c) => c.code === code)
    return found ? found.name : "บ.ระยองอีซูซุเซลส์ จก."
  }

  const getBranchName = (cmp: string, brn: string) => {
    const full = `${cmp}${brn}`
    const found = branches.find((b) => b.full_code === full || b.branch_code === brn)
    return found ? found.name : "สำนักงานใหญ่"
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* ── 1. Compact Header (shrink-0) ── */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold text-foreground tracking-wide shrink-0">APM110</span>
            <div className="h-4 w-px bg-border shrink-0" />
            <h1 className="text-xs font-semibold text-foreground truncate">
              บันทึกและพิมพ์ใบสั่งซื้อ ไม่อ้างใบขอเสนอซื้อ
            </h1>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">
              (Issue Purchasing Invoice As Request)
            </span>
            <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/30">
              DSPF: APM110S
            </Badge>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center border rounded h-7 px-2 bg-background text-xs">
              <span className="text-[11px] text-muted-foreground mr-1.5">ประเภท:</span>
              <select
                value={docFilter}
                onChange={(e) => {
                  setDocFilter(e.target.value)
                  setPage(1)
                }}
                className="bg-transparent border-none text-xs focus:outline-none cursor-pointer"
              >
                <option value="ALL">ทั้งหมด (All Types)</option>
                <option value="502">502 - ใบสั่งซื้อทั่วไป (Other)</option>
                <option value="501">501 - ใบสั่งซื้อรถยนต์ (Car)</option>
              </select>
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหาเลขที่ PO / ผู้ขาย..."
                className="pl-8 h-7 text-xs w-48"
              />
            </div>

            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={fetchOrders} title="รีเฟรช (F5)">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>
      </div>

      {/* ── 2. Metrics / Subfile Summary Bar (shrink-0) ── */}
      <div className="px-4 py-1.5 bg-muted/20 border-b flex items-center justify-between text-xs shrink-0">
        <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
          <span>
            ตาราง AS/400: <strong className="text-foreground">iszdta.BIKOT3</strong> (Header),{" "}
            <strong className="text-foreground">BIKOM3</strong> (Items)
          </span>
          <span>•</span>
          <span>
            จำนวนใบสั่งซื้อทั้งหมด: <strong className="text-foreground">{orders.length}</strong> รายการ
          </span>
        </div>
        <div className="text-xs">
          <span className="text-muted-foreground mr-1.5">ยอดรวมสั่งซื้อสะสม:</span>
          <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
            {formatCurrency(grandTotalSpend)}
          </span>
          <span className="text-[10px] text-muted-foreground ml-1">บาท</span>
        </div>
      </div>

      {/* ── 3. Subfile Main Table (flex-1 min-h-0 overflow-auto) ── */}
      <div className="flex-1 min-h-0 overflow-auto">
        <Table className="min-w-full">
          <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur-sm z-10 border-b">
            <TableRow className="border-b hover:bg-transparent text-[11px]">
              <TableHead className="w-8 text-center font-semibold"></TableHead>
              <TableHead className="w-16 text-center font-semibold">สถานะ</TableHead>
              <TableHead className="w-20 text-center font-semibold">รหัสเอกสาร</TableHead>
              <TableHead className="w-24 font-semibold">เลขที่ใบสั่งซื้อ</TableHead>
              <TableHead className="w-24 font-semibold">วันที่สั่งซื้อ</TableHead>
              <TableHead className="w-20 font-semibold">รหัสผู้ขาย</TableHead>
              <TableHead className="font-semibold">ชื่อผู้จำหน่าย / เจ้าหนี้</TableHead>
              <TableHead className="w-28 font-semibold">แผนก</TableHead>
              <TableHead className="w-20 text-center font-semibold">คลัง</TableHead>
              <TableHead className="w-20 text-right font-semibold">จำนวนรวม</TableHead>
              <TableHead className="w-28 text-right font-semibold">ยอดเงินรวม (บาท)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground">
                  กำลังโหลดข้อมูลจาก AS/400 iszdta...
                </TableCell>
              </TableRow>
            ) : paginatedOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground">
                  ไม่พบรายการใบสั่งซื้อ
                </TableCell>
              </TableRow>
            ) : (
              paginatedOrders.map((ord) => {
                const isSelected = selectedOrderNo === ord.order_no
                return (
                  <TableRow
                    key={ord.order_no}
                    onClick={() => setSelectedOrderNo(ord.order_no)}
                    onDoubleClick={() => handleViewOrder(ord.order_no)}
                    className={`cursor-pointer transition-colors border-b text-xs ${
                      isSelected ? "bg-primary/10 hover:bg-primary/15" : "hover:bg-muted/40"
                    }`}
                  >
                    <TableCell className="text-center font-mono text-[11px] py-1.5 px-2 text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      {ord.status === "C" ? (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 text-muted-foreground border-muted">
                          Cancelled
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 text-emerald-600 border-emerald-500/30 bg-emerald-50/50">
                          Active
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-mono text-[11px] py-1.5">
                      <span className={ord.doc_code === "501" ? "text-amber-600 font-bold" : "text-blue-600 font-bold"}>
                        {ord.doc_code}
                      </span>
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold py-1.5 text-foreground">
                      {ord.order_no}
                    </TableCell>
                    <TableCell className="font-mono text-xs py-1.5 text-muted-foreground">
                      {ord.order_date_formatted}
                    </TableCell>
                    <TableCell className="font-mono text-xs py-1.5">{ord.vendor_code}</TableCell>
                    <TableCell className="text-xs py-1.5 truncate max-w-[220px]" title={ord.vendor_name}>
                      {ord.vendor_name}
                    </TableCell>
                    <TableCell className="text-xs py-1.5 text-muted-foreground">{ord.dept_name}</TableCell>
                    <TableCell className="text-center font-mono text-xs py-1.5 text-muted-foreground">
                      {ord.warehouse_code}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs py-1.5">
                      {ord.total_qty.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs py-1.5 font-semibold text-rose-600 dark:text-rose-400">
                      {formatCurrency(ord.total_amount)}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* ── 4. Pinned Action Bar & Pagination (shrink-0 border-t bg-muted/5) ── */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination bar */}
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/40 text-[10px] text-muted-foreground">
          <span>
            แสดง {filteredOrders.length > 0 ? (page - 1) * pageSize + 1 : 0} ถึง{" "}
            {Math.min(page * pageSize, filteredOrders.length)} จาก {filteredOrders.length} รายการ
            (ดับเบิลคลิกที่แถวเพื่อดูรายละเอียด / พิมพ์)
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-5 w-5"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3 w-3" />
            </Button>
            <span className="px-1 font-mono text-muted-foreground">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="h-5 w-5"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-3 w-3" />
            </Button>
          </div>
        </div>

        {/* Function Keys Action Bar */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Button size="sm" className="h-7 text-xs" onClick={handleOpenCreate}>
            <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มรายการ (F1)
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            disabled={!selectedOrderNo}
            onClick={() => selectedOrderNo && handleViewOrder(selectedOrderNo)}
          >
            <Eye className="mr-1 h-3.5 w-3.5" /> ดูรายละเอียด/พิมพ์ (F5)
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
            disabled={!selectedOrderNo}
            onClick={handleCancelOrder}
          >
            <X className="mr-1 h-3.5 w-3.5" /> ยกเลิกใบสั่งซื้อ
          </Button>

          <div className="flex-1" />

          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.push("/purchasing")}>
            <ArrowLeft className="mr-1 h-3.5 w-3.5" /> ออก (F3)
          </Button>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          ── MULTI-STEP WIZARD MODAL (AS/400 SCRR01 -> SCRN07) ──
         ════════════════════════════════════════════════════════════════════════ */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background">
          {/* Modal Header */}
          <DialogHeader className="px-5 py-3 border-b bg-card shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-primary" />
                <DialogTitle className="text-sm font-semibold">
                  บันทึกและพิมพ์ใบสั่งซื้อ ไม่อ้างใบขอเสนอซื้อ (APM110)
                </DialogTitle>
              </div>

              {/* Step indicator pills */}
              <div className="flex items-center gap-1 text-[11px]">
                <span className={`px-2 py-0.5 rounded ${currentStep === 1 ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground"}`}>
                  1. ประเภท
                </span>
                <span className="text-muted-foreground">→</span>
                <span className={`px-2 py-0.5 rounded ${currentStep === 2 ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground"}`}>
                  2. บริษัท/สาขา
                </span>
                <span className="text-muted-foreground">→</span>
                <span className={`px-2 py-0.5 rounded ${currentStep === 3 ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground"}`}>
                  3. ผู้ขาย/PO No.
                </span>
                <span className="text-muted-foreground">→</span>
                <span className={`px-2 py-0.5 rounded ${currentStep === 4 ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground"}`}>
                  4. เงื่อนไข
                </span>
                <span className="text-muted-foreground">→</span>
                <span className={`px-2 py-0.5 rounded ${currentStep === 5 ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground"}`}>
                  5. รายการสินค้า ({lineItems.length})
                </span>
                <span className="text-muted-foreground">→</span>
                <span className={`px-2 py-0.5 rounded ${currentStep === 6 ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground"}`}>
                  6. สรุปยอด
                </span>
              </div>
            </div>
          </DialogHeader>

          {/* Modal Body: Switch by currentStep */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5">
            {/* ── STEP 1: SCRR01 (Purchasing Order Type & Month) ── */}
            {currentStep === 1 && (
              <div className="space-y-6 max-w-lg mx-auto py-6">
                <div className="text-center space-y-1">
                  <Badge variant="outline" className="text-xs bg-muted">Format: SCRR01</Badge>
                  <h2 className="text-sm font-semibold">ระบุประเภทใบสั่งซื้อและเดือนที่ทำรายการ</h2>
                  <p className="text-xs text-muted-foreground">
                    กำหนดหมวดเอกสาร (501 ยานยนต์ หรือ 502 สินค้าทั่วไป) และงวดบัญชี MM/YY
                  </p>
                </div>

                <div className="space-y-4 border rounded-lg p-5 bg-card/60 shadow-sm">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold">ประเภทการสั่งซื้อ (Purchasing Order Type)</label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setPoType("N")
                          setDocCode("502")
                        }}
                        className={`p-3 rounded-lg border text-left flex flex-col gap-1 transition-all ${
                          poType === "N" ? "border-primary bg-primary/10 ring-1 ring-primary" : "hover:bg-muted/50"
                        }`}
                      >
                        <span className="font-bold text-xs text-foreground">N — Other (ทั่วไป/อะไหล่)</span>
                        <span className="text-[11px] text-muted-foreground">รหัสเอกสาร 502 เอกสารใบสั่งซื้อ (ทั่วไป)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPoType("Y")
                          setDocCode("501")
                        }}
                        className={`p-3 rounded-lg border text-left flex flex-col gap-1 transition-all ${
                          poType === "Y" ? "border-primary bg-primary/10 ring-1 ring-primary" : "hover:bg-muted/50"
                        }`}
                      >
                        <span className="font-bold text-xs text-foreground">Y — Car (รถยนต์/แชสซี)</span>
                        <span className="text-[11px] text-muted-foreground">รหัสเอกสาร 501 เอกสารใบสั่งซื้อ (ยานยนต์)</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold">เดือน/ปีที่ทำรายการ (Transaction Month)</label>
                    <Input
                      value={transMonth}
                      onChange={(e) => setTransMonth(e.target.value)}
                      maxLength={5}
                      className="font-mono text-center text-sm font-bold h-9"
                    />
                    <span className="text-[10px] text-muted-foreground block text-center">รูปแบบ MM/YY (เช่น 09/26)</span>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: SCRN00 (Company & Branch) ── */}
            {currentStep === 2 && (
              <div className="space-y-6 max-w-lg mx-auto py-6">
                <div className="text-center space-y-1">
                  <Badge variant="outline" className="text-xs bg-muted">Format: SCRN00</Badge>
                  <h2 className="text-sm font-semibold">เลือกรหัสบริษัทและสาขา</h2>
                  <p className="text-xs text-muted-foreground">
                    รหัสเอกสาร: <strong>{docCode}</strong> | ประเภท: <strong>{poType}</strong> | งวด: <strong>{transMonth}</strong>
                  </p>
                </div>

                <div className="space-y-4 border rounded-lg p-5 bg-card/60 shadow-sm">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">รหัสบริษัท (Company Code)</label>
                    <div className="flex gap-2">
                      <select
                        value={companyCode}
                        onChange={(e) => setCompanyCode(e.target.value)}
                        className="flex-1 h-9 rounded-md border border-input bg-background px-3 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                      >
                        {companies.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} — {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">รหัสสาขา (Branch Code)</label>
                    <select
                      value={branchCode}
                      onChange={(e) => setBranchCode(e.target.value)}
                      className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                    >
                      {branches
                        .filter((b) => !b.company_code || b.company_code === companyCode)
                        .map((b) => (
                          <option key={b.full_code} value={b.branch_code}>
                            {b.branch_code} — {b.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="pt-2 border-t text-[11px] text-muted-foreground space-y-1">
                    <div>บริษัท: <strong className="text-foreground">{getCompanyName(companyCode)}</strong></div>
                    <div>สาขา: <strong className="text-foreground">{getBranchName(companyCode, branchCode)}</strong></div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 3: SCRN02 (Vendor, Dept, Date & PO Number) ── */}
            {currentStep === 3 && (
              <div className="space-y-5 max-w-xl mx-auto py-2">
                <div className="bg-muted/30 border rounded-md p-3 text-xs flex items-center justify-between">
                  <div>
                    <span className="text-muted-foreground">เอกสาร:</span> <strong>{docCode}</strong> ({docCode === "501" ? "รถยนต์" : "ทั่วไป"})
                    <span className="mx-2">|</span>
                    <span className="text-muted-foreground">บริษัท/สาขา:</span> <strong>{companyCode}-{branchCode}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">งวด:</span> <strong>{transMonth}</strong>
                  </div>
                </div>

                <div className="border rounded-lg p-5 bg-card/60 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b">
                    <span className="text-xs font-semibold">เลขที่ใบสั่งซื้อ (Purchasing Order No.)</span>
                    <span className="font-mono text-sm font-bold text-red-700 dark:text-red-400">
                      {poNumber || "กำลังสร้างเลขที่..."}
                    </span>
                  </div>

                  {/* Vendor Selection */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold">รหัสผู้จำหน่าย/เจ้าหนี้ (Vendor No.)</label>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 text-[11px]"
                        onClick={openVendorLookup}
                      >
                        <Search className="h-3 w-3 mr-1" /> ค้นหาผู้ขาย (F2 / F4)
                      </Button>
                    </div>

                    <div className="flex gap-2">
                      <Input
                        value={vendorCode}
                        onChange={(e) => setVendorCode(e.target.value)}
                        placeholder="กรอกรหัส 5 หลัก (เช่น 30001)"
                        maxLength={5}
                        className="font-mono text-xs w-36"
                      />
                      <Input
                        value={vendorName}
                        readOnly
                        placeholder="ชื่อผู้จำหน่าย"
                        className="text-xs flex-1 bg-muted/20"
                      />
                    </div>
                  </div>

                  {/* Vendor Address Card */}
                  {vendorAddress && (
                    <div className="p-3 bg-muted/20 border rounded text-[11px] text-muted-foreground space-y-1">
                      <div><strong className="text-foreground">ที่อยู่:</strong> {vendorAddress}</div>
                    </div>
                  )}

                  {/* Department & Date */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold">รหัสแผนก (Department Code)</label>
                      <select
                        value={deptCode}
                        onChange={(e) => setDeptCode(e.target.value)}
                        className="w-full h-8 rounded-md border border-input bg-background px-3 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                      >
                        {departments.map((d) => (
                          <option key={d.code} value={d.code}>
                            {d.code} — {d.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold">วันที่สั่งซื้อ (P.O. Date)</label>
                      <AS400DatePicker
                        value={poDate}
                        onChange={setPoDate}
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 4: SCRN04 (Order Terms, Warehouse & Shipping) ── */}
            {currentStep === 4 && (
              <div className="space-y-4 max-w-2xl mx-auto py-2">
                <div className="bg-muted/30 border rounded-md p-3 text-xs flex items-center justify-between">
                  <div>
                    <span className="text-muted-foreground">ผู้ขาย:</span> <strong>{vendorCode}</strong> {vendorName}
                  </div>
                  <div>
                    <span className="text-muted-foreground">เลขที่ PO:</span>{" "}
                    <strong className="font-mono text-red-700 dark:text-red-400">{poNumber}</strong>
                  </div>
                </div>

                <div className="border rounded-lg p-5 bg-card/60 shadow-sm space-y-4 text-xs">
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="font-semibold">วิธีการสั่งซื้อ (Order Type)</label>
                      <select
                        value={orderType}
                        onChange={(e) => setOrderType(e.target.value)}
                        className="w-full h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="P">P — ทางโทรศัพท์ (Phone)</option>
                        <option value="T">T — เทเล็กซ์ (Telex)</option>
                        <option value="S">S — พนักงานขาย (Salesman)</option>
                        <option value="L">L — จดหมาย (Letter)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold">เลขที่ขอเสนอซื้อ (Requisition No.)</label>
                      <Input
                        value={reqNo}
                        onChange={(e) => setReqNo(e.target.value)}
                        placeholder="เช่น PR-1002"
                        className="h-8 text-xs font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold">เครดิตเทอม (Credit Term วัน)</label>
                      <Input
                        type="number"
                        value={creditTerm}
                        onChange={(e) => setCreditTerm(Number(e.target.value))}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="font-semibold">คลังปลายทาง (Warehouse)</label>
                      <select
                        value={warehouseCode}
                        onChange={(e) => setWarehouseCode(e.target.value)}
                        className="w-full h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
                      >
                        {warehouses.map((w) => (
                          <option key={w.code} value={w.code}>
                            {w.code} — {w.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold">ภาษีมูลค่าเพิ่ม (VAT Y/N)</label>
                      <select
                        value={vatFlag}
                        onChange={(e) => setVatFlag(e.target.value)}
                        className="w-full h-8 rounded-md border border-input bg-background px-2 py-1 text-xs font-bold"
                      >
                        <option value="Y">Y — มี VAT 7%</option>
                        <option value="N">N — ไม่มี VAT (0%)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold">สกุลเงิน (Currency / Rate)</label>
                      <div className="flex gap-1">
                        <select
                          value={currencyCode}
                          onChange={(e) => setCurrencyCode(e.target.value)}
                          className="w-24 h-8 rounded-md border border-input bg-background px-2 py-1 text-xs"
                        >
                          <option value="BHT">BHT</option>
                          <option value="USD">USD</option>
                        </select>
                        <Input
                          type="number"
                          step="0.0001"
                          value={exchangeRate}
                          onChange={(e) => setExchangeRate(Number(e.target.value))}
                          className="h-8 text-xs font-mono flex-1"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Note descriptions 3 lines */}
                  <div className="space-y-1.5 pt-2 border-t">
                    <label className="font-semibold">หมายเหตุ / ข้อมูลจัดส่ง (Note Description 3 บรรทัด)</label>
                    <Input
                      value={desc1}
                      onChange={(e) => setDesc1(e.target.value)}
                      placeholder="บรรทัดที่ 1 (ชื่อ/รายละเอียด)"
                      maxLength={30}
                      className="h-8 text-xs mb-1"
                    />
                    <Input
                      value={desc2}
                      onChange={(e) => setDesc2(e.target.value)}
                      placeholder="บรรทัดที่ 2 (ที่อยู่จัดส่ง)"
                      maxLength={30}
                      className="h-8 text-xs mb-1"
                    />
                    <Input
                      value={desc3}
                      onChange={(e) => setDesc3(e.target.value)}
                      placeholder="บรรทัดที่ 3 (ข้อมูลเพิ่มเติม)"
                      maxLength={30}
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="flex items-center gap-4 pt-1">
                    <label className="font-semibold">ภาษาสำหรับพิมพ์ (Print Language):</label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="printLang"
                        value="1"
                        checked={printLang === "1"}
                        onChange={() => setPrintLang("1")}
                      />
                      <span>1 — ภาษาไทย</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="printLang"
                        value="2"
                        checked={printLang === "2"}
                        onChange={() => setPrintLang("2")}
                      />
                      <span>2 — ภาษาอังกฤษ</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 5: SCRN05 / SCRDA01 (Line Items Entry Subfile Grid) ── */}
            {currentStep === 5 && (
              <div className="space-y-4 py-1">
                {/* Header Strip */}
                <div className="bg-muted/30 border rounded-md px-3 py-2 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span>
                      เลขที่ PO: <strong className="font-mono text-red-700 dark:text-red-400">{poNumber}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      ผู้ขาย: <strong>{vendorCode}</strong> {vendorName}
                    </span>
                  </div>
                  <div>
                    <span>
                      คลัง: <strong>{warehouseCode}</strong> | แผนก: <strong>{deptCode}</strong>
                    </span>
                  </div>
                </div>

                {/* Subfile Grid Table */}
                <div className="border rounded-md overflow-hidden bg-card">
                  <div className="max-h-[220px] overflow-auto">
                    <Table className="min-w-full text-xs">
                      <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur-sm z-10 border-b">
                        <TableRow className="text-[11px]">
                          <TableHead className="w-10 text-center">ลำดับ</TableHead>
                          <TableHead className="w-28">รหัสสินค้า</TableHead>
                          <TableHead>ชื่อสินค้า / รายละเอียด</TableHead>
                          {poType === "Y" && <TableHead className="w-24">เลขตัวถัง</TableHead>}
                          {poType === "Y" && <TableHead className="w-20">เลขเครื่อง</TableHead>}
                          <TableHead className="w-16 text-right">จำนวน</TableHead>
                          <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                          <TableHead className="w-28 text-right">ยอดเงินรวม</TableHead>
                          <TableHead className="w-12 text-center"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lineItems.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={poType === "Y" ? 9 : 7}
                              className="text-center py-8 text-muted-foreground text-xs"
                            >
                              ยังไม่มีรายการสินค้า กรุณากรอกข้อมูลสินค้าด้านล่างแล้วกด "เพิ่มรายการนี้ (Enter)"
                            </TableCell>
                          </TableRow>
                        ) : (
                          lineItems.map((item, idx) => (
                            <TableRow key={idx} className="border-b">
                              <TableCell className="text-center font-mono py-1">{item.seq_no}</TableCell>
                              <TableCell className="font-mono font-semibold py-1">{item.item_code}</TableCell>
                              <TableCell className="py-1 truncate max-w-[200px]">{item.item_name}</TableCell>
                              {poType === "Y" && <TableCell className="font-mono py-1">{item.frame_no}</TableCell>}
                              {poType === "Y" && <TableCell className="font-mono py-1">{item.engine_no}</TableCell>}
                              <TableCell className="text-right font-mono py-1">{item.qty1}</TableCell>
                              <TableCell className="text-right font-mono py-1">{formatCurrency(item.unit_cost1)}</TableCell>
                              <TableCell className="text-right font-mono py-1 font-semibold text-rose-600">
                                {formatCurrency(item.amount)}
                              </TableCell>
                              <TableCell className="text-center py-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-destructive hover:bg-destructive/10"
                                  onClick={() => handleRemoveItem(idx)}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Subfile Input Line (Form for adding new row) */}
                <div className="border rounded-lg p-3 bg-muted/20 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>กรอกรายการสินค้าใหม่ (SCRN05 Subfile Entry):</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-6 text-[11px]"
                      onClick={openProductLookup}
                    >
                      <Search className="h-3 w-3 mr-1" /> ค้นหาสินค้า (F2 / F4)
                    </Button>
                  </div>

                  <div className="grid grid-cols-12 gap-2 text-xs">
                    <div className="col-span-3">
                      <label className="text-[10px] text-muted-foreground block mb-0.5">รหัสสินค้า (Prod.Code)</label>
                      <Input
                        value={itemInputCode}
                        onChange={(e) => setItemInputCode(e.target.value)}
                        placeholder="รหัสสินค้า"
                        className="h-8 text-xs font-mono"
                      />
                    </div>

                    <div className="col-span-3">
                      <label className="text-[10px] text-muted-foreground block mb-0.5">ชื่อสินค้า</label>
                      <Input
                        value={itemInputName}
                        onChange={(e) => setItemInputName(e.target.value)}
                        placeholder="ชื่อสินค้า"
                        className="h-8 text-xs"
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="text-[10px] text-muted-foreground block mb-0.5">จำนวน (Qty)</label>
                      <Input
                        type="number"
                        min="1"
                        value={itemInputQty1}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setItemInputQty1(Number(e.target.value))}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="text-[10px] text-muted-foreground block mb-0.5">ราคาต่อหน่วย</label>
                      <Input
                        type="number"
                        step="0.01"
                        value={itemInputCost1}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setItemInputCost1(Number(e.target.value))}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="text-[10px] text-muted-foreground block mb-0.5">รวมเงิน (บาท)</label>
                      <div className="h-8 px-2 border rounded bg-muted/40 flex items-center justify-end font-mono font-bold text-rose-600">
                        {formatCurrency(itemInputQty1 * itemInputCost1)}
                      </div>
                    </div>
                  </div>

                  {poType === "Y" && (
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1 border-t">
                      <div>
                        <label className="text-[10px] text-muted-foreground block mb-0.5">เลขตัวถัง (Frame No.)</label>
                        <Input
                          value={itemInputFrame}
                          onChange={(e) => setItemInputFrame(e.target.value)}
                          placeholder="เลขตัวถัง"
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-muted-foreground block mb-0.5">เลขเครื่องยนต์ (Engine No.)</label>
                        <Input
                          value={itemInputEngine}
                          onChange={(e) => setItemInputEngine(e.target.value)}
                          placeholder="เลขเครื่องยนต์"
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-muted-foreground block mb-0.5">รหัสสี (Color)</label>
                        <Input
                          value={itemInputColor}
                          onChange={(e) => setItemInputColor(e.target.value)}
                          placeholder="รหัสสี เช่น SKW"
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={handleAddItem}
                    >
                      <Plus className="h-3 w-3 mr-1" /> เพิ่มรายการนี้ (Enter)
                    </Button>
                  </div>
                </div>

                {/* Subfile Items Total bar */}
                <div className="flex items-center justify-between p-3 bg-muted/30 border rounded text-xs">
                  <div>
                    จำนวนสินค้าทั้งหมด: <strong>{lineItems.length}</strong> รายการ | รวมทั้งสิ้น{" "}
                    <strong>{lineItems.reduce((s, it) => s + it.qty1, 0)}</strong> หน่วย
                  </div>
                  <div>
                    ยอดรวมย่อย:{" "}
                    <strong className="font-mono text-sm text-rose-600 font-bold">
                      {formatCurrency(subtotal)}
                    </strong>{" "}
                    บาท
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 6: SCRN07 (Order Summary & Thai Baht Text Confirmation) ── */}
            {currentStep === 6 && (
              <div className="space-y-6 max-w-lg mx-auto py-4">
                <div className="text-center space-y-1">
                  <Badge variant="outline" className="text-xs bg-muted">Format: SCRN07</Badge>
                  <h2 className="text-sm font-semibold">สรุปยอดรวมและการยืนยันออกใบสั่งซื้อ</h2>
                  <p className="text-xs text-muted-foreground">
                    ตรวจสอบยอดเงินรวมและตัวหนังสือภาษาไทยก่อนบันทึกข้อมูลหลัก
                  </p>
                </div>

                <div className="border rounded-lg p-5 bg-card/60 shadow-sm space-y-4 text-xs">
                  <div className="space-y-2 pb-3 border-b">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">เลขที่ใบสั่งซื้อ:</span>
                      <span className="font-mono font-bold text-red-700 dark:text-red-400">{poNumber}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">ผู้จำหน่าย / เจ้าหนี้:</span>
                      <span className="font-semibold">{vendorCode} — {vendorName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">วันที่ออกใบสั่งซื้อ:</span>
                      <span className="font-mono">{poDate}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">จำนวนรายการสินค้า:</span>
                      <span>{lineItems.length} รายการ</span>
                    </div>
                  </div>

                  {/* Financial Totals */}
                  <div className="space-y-2 pt-1 font-mono">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">ยอดเงินรวมสินค้า (Subtotal):</span>
                      <span>{formatCurrency(subtotal)} บาท</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">ภาษีมูลค่าเพิ่ม VAT 7%:</span>
                      <span>{formatCurrency(vatAmount)} บาท</span>
                    </div>
                    <div className="flex justify-between text-sm font-bold pt-2 border-t">
                      <span className="text-foreground">ยอดเงินรวมสุทธิ (Net Total):</span>
                      <span className="text-rose-600 text-base">{formatCurrency(netTotal)} บาท</span>
                    </div>
                  </div>

                  {/* Thai Baht Text Box (AMTNO$) */}
                  <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-500/30 rounded-md">
                    <div className="text-[10px] text-emerald-800 dark:text-emerald-400 font-semibold mb-1">
                      จำนวนเงินตัวหนังสือภาษาไทย (AMTNO$):
                    </div>
                    <div className="font-semibold text-emerald-900 dark:text-emerald-300 text-xs">
                      ( {thaiBahtText(netTotal)} )
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <DialogFooter className="px-5 py-3 border-t bg-muted/10 shrink-0 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={handleStepBack}
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1" />
              {currentStep === 1 ? "ยกเลิก (F12)" : "ย้อนกลับ (F12)"}
            </Button>

            <div className="flex items-center gap-2">
              {currentStep === 1 && (
                <Button size="sm" className="h-8 text-xs" onClick={handleStep1Submit}>
                  ดำเนินการต่อ (Enter)
                </Button>
              )}

              {currentStep === 2 && (
                <Button size="sm" className="h-8 text-xs" onClick={handleStep2Submit}>
                  ดำเนินการต่อ (Enter)
                </Button>
              )}

              {currentStep === 3 && (
                <Button size="sm" className="h-8 text-xs" onClick={handleStep3Submit}>
                  ดำเนินการต่อ (Enter)
                </Button>
              )}

              {currentStep === 4 && (
                <Button size="sm" className="h-8 text-xs" onClick={handleStep4Submit}>
                  ไปยังรายการสินค้า (Enter)
                </Button>
              )}

              {currentStep === 5 && (
                <Button
                  size="sm"
                  className="h-8 text-xs"
                  disabled={lineItems.length === 0}
                  onClick={() => setCurrentStep(6)}
                >
                  <Check className="h-3.5 w-3.5 mr-1" /> จบการสั่งซื้อ (F1 - End of P.O.)
                </Button>
              )}

              {currentStep === 6 && (
                <Button
                  size="sm"
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={saving}
                  onClick={handleSaveOrder}
                >
                  <Check className="h-3.5 w-3.5 mr-1" />
                  {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกใบสั่งซื้อ (Enter)"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════════════════════════════════════════════════════════════════════════
          ── VENDOR LOOKUP MODAL (F2/F4) ──
         ════════════════════════════════════════════════════════════════════════ */}
      <Dialog open={vendorLookupOpen} onOpenChange={setVendorLookupOpen}>
        <DialogContent className="max-w-xl max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-4 py-3 border-b shrink-0">
            <DialogTitle className="text-xs font-semibold">ค้นหาผู้จำหน่าย / เจ้าหนี้ (Vendor Search)</DialogTitle>
          </DialogHeader>
          <div className="p-3 border-b shrink-0">
            <Input
              value={vendorSearchTxt}
              onChange={(e) => setVendorSearchTxt(e.target.value)}
              placeholder="ค้นหาด้วยรหัส หรือชื่อผู้ขาย..."
              className="h-8 text-xs"
            />
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="min-w-full text-xs">
              <TableHeader className="sticky top-0 bg-muted z-10">
                <TableRow className="text-[11px]">
                  <TableHead className="w-20">รหัส</TableHead>
                  <TableHead>ชื่อผู้จำหน่าย (ไทย)</TableHead>
                  <TableHead className="w-24">เขต/จังหวัด</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendorList
                  .filter((v) => {
                    if (!vendorSearchTxt.trim()) return true
                    const s = vendorSearchTxt.toLowerCase()
                    return (
                      v.vendor_code.toLowerCase().includes(s) ||
                      v.vendor_name_th.toLowerCase().includes(s)
                    )
                  })
                  .map((v) => (
                    <TableRow
                      key={v.vendor_code}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleSelectVendor(v)}
                    >
                      <TableCell className="font-mono font-bold py-1.5">{v.vendor_code}</TableCell>
                      <TableCell className="py-1.5">{v.vendor_name_th}</TableCell>
                      <TableCell className="py-1.5 text-muted-foreground">{v.changwat_code || "-"}</TableCell>
                      <TableCell className="py-1.5 text-center">
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ════════════════════════════════════════════════════════════════════════
          ── PRODUCT LOOKUP MODAL (F2/F4) ──
         ════════════════════════════════════════════════════════════════════════ */}
      <Dialog open={productLookupOpen} onOpenChange={setProductLookupOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-4 py-3 border-b shrink-0">
            <DialogTitle className="text-xs font-semibold">ค้นหาสินค้า / วัตถุดิบ (Product Search)</DialogTitle>
          </DialogHeader>
          <div className="p-3 border-b shrink-0">
            <Input
              value={productSearchTxt}
              onChange={(e) => setProductSearchTxt(e.target.value)}
              placeholder="ค้นหาด้วยรหัส หรือชื่อสินค้า..."
              className="h-8 text-xs"
            />
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="min-w-full text-xs">
              <TableHeader className="sticky top-0 bg-muted z-10">
                <TableRow className="text-[11px]">
                  <TableHead className="w-28">รหัสสินค้า</TableHead>
                  <TableHead>ชื่อสินค้า</TableHead>
                  <TableHead className="w-20 text-center">หน่วยนับ</TableHead>
                  <TableHead className="w-24 text-right">ต้นทุนมาตรฐาน</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productList
                  .filter((p) => {
                    if (!productSearchTxt.trim()) return true
                    const s = productSearchTxt.toLowerCase()
                    return (
                      p.product_code.toLowerCase().includes(s) ||
                      p.name_th.toLowerCase().includes(s)
                    )
                  })
                  .map((p) => (
                    <TableRow
                      key={p.product_code}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleSelectProduct(p)}
                    >
                      <TableCell className="font-mono font-bold py-1.5">{p.product_code}</TableCell>
                      <TableCell className="py-1.5">{p.name_th}</TableCell>
                      <TableCell className="text-center py-1.5 text-muted-foreground">{p.unit1 || "-"}</TableCell>
                      <TableCell className="text-right font-mono py-1.5 font-semibold text-rose-600">
                        {formatCurrency(p.cost1)}
                      </TableCell>
                      <TableCell className="py-1.5 text-center">
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ════════════════════════════════════════════════════════════════════════
          ── PRINT ORDER MODAL VIEW (CONPRT Official Form) ──
         ════════════════════════════════════════════════════════════════════════ */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-3xl max-h-[95vh] flex flex-col p-0 overflow-hidden bg-background">
          <DialogHeader className="px-5 py-3 border-b bg-card shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-primary" />
              <DialogTitle className="text-xs font-semibold">
                พิมพ์ใบสั่งซื้อ — Purchase Order #{printData?.header?.ORDOT3}
              </DialogTitle>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                className="h-7 text-xs"
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5 mr-1" /> สั่งพิมพ์เอกสาร
              </Button>
            </div>
          </DialogHeader>

          {/* Printable Document Sheet */}
          <div className="flex-1 min-h-0 overflow-y-auto p-6 bg-white text-slate-900 print:p-0">
            {printData && (
              <div className="border border-slate-300 p-6 rounded-sm shadow-sm max-w-2xl mx-auto text-xs space-y-4">
                {/* Company Header */}
                <div className="flex justify-between items-start border-b pb-3">
                  <div>
                    <h2 className="text-sm font-bold tracking-wide">
                      {printData.header.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
                    </h2>
                    <p className="text-[11px] text-slate-600">
                      {printData.header.branch_name || "สำนักงานใหญ่"}
                    </p>
                    <p className="text-[10px] text-slate-500">เลขประจำตัวผู้เสียภาษี: 0215536000123</p>
                  </div>
                  <div className="text-right">
                    <h1 className="text-base font-bold text-red-700 tracking-wider">ใบสั่งซื้อ</h1>
                    <p className="text-[11px] font-semibold">PURCHASE ORDER</p>
                    <p className="font-mono text-xs font-bold mt-1">เลขที่: {printData.header.ORDOT3}</p>
                    <p className="font-mono text-[11px] text-slate-600">วันที่: {printData.header.order_date_formatted}</p>
                  </div>
                </div>

                {/* Vendor and Terms Information */}
                <div className="grid grid-cols-2 gap-4 border-b pb-3 text-[11px]">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-700">ผู้จำหน่าย / ผู้ขาย:</p>
                    <p className="font-bold text-xs">{printData.header.VNOOT3} — {printData.header.vendor_name}</p>
                    <p className="text-slate-600">{printData.header.vendor_address1}</p>
                    <p className="text-slate-600">{printData.header.vendor_address2}</p>
                  </div>
                  <div className="space-y-1 text-right">
                    <p><span className="text-slate-500">รหัสเอกสาร:</span> <strong>{printData.header.DCDOT3}</strong></p>
                    <p><span className="text-slate-500">แผนก:</span> <strong>{printData.header.dept_name || printData.header.DEPOT3}</strong></p>
                    <p><span className="text-slate-500">คลังปลายทาง:</span> <strong>{printData.header.TWHOT3}</strong></p>
                    <p><span className="text-slate-500">เครดิตเทอม:</span> <strong>{printData.header.CRTOT3} วัน</strong></p>
                  </div>
                </div>

                {/* Items Table */}
                <div className="border rounded-sm overflow-hidden">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b text-[11px]">
                        <th className="py-1.5 px-2 text-center w-10 border-r">ลำดับ</th>
                        <th className="py-1.5 px-2 text-left w-28 border-r">รหัสสินค้า</th>
                        <th className="py-1.5 px-2 text-left border-r">รายการสินค้า</th>
                        <th className="py-1.5 px-2 text-right w-16 border-r">จำนวน</th>
                        <th className="py-1.5 px-2 text-right w-24 border-r">ราคา/หน่วย</th>
                        <th className="py-1.5 px-2 text-right w-28">ยอดเงิน (บาท)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {printData.lines.map((line, idx) => (
                        <tr key={idx} className="border-b">
                          <td className="py-1.5 px-2 text-center font-mono border-r">{line.seq_no}</td>
                          <td className="py-1.5 px-2 font-mono font-semibold border-r">{line.item_code}</td>
                          <td className="py-1.5 px-2 border-r">
                            <div>{line.item_name}</div>
                            {(line.frame_no || line.engine_no) && (
                              <div className="text-[10px] text-slate-500 font-mono">
                                ตัวถัง: {line.frame_no} | เครื่อง: {line.engine_no} {line.color_code ? `| สี: ${line.color_code}` : ""}
                              </div>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono border-r">{line.qty1}</td>
                          <td className="py-1.5 px-2 text-right font-mono border-r">{formatCurrency(line.unit_cost1)}</td>
                          <td className="py-1.5 px-2 text-right font-mono font-bold">{formatCurrency(line.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals Section */}
                <div className="flex justify-between items-start pt-2 border-t text-xs">
                  <div className="max-w-xs space-y-1">
                    <p className="text-[10px] text-slate-500">จำนวนเงินตัวหนังสือ:</p>
                    <p className="font-semibold text-emerald-800 text-[11px]">
                      ( {thaiBahtText(printData.header.UC1OT3)} )
                    </p>
                  </div>
                  <div className="w-56 space-y-1 text-right font-mono text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">ยอดรวมสินค้า:</span>
                      <span>{formatCurrency(printData.header.UC1OT3)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">ภาษีมูลค่าเพิ่ม:</span>
                      <span>0.00</span>
                    </div>
                    <div className="flex justify-between text-sm font-bold border-t pt-1 text-red-700">
                      <span>ยอดเงินสุทธิ:</span>
                      <span>{formatCurrency(printData.header.UC1OT3)} บาท</span>
                    </div>
                  </div>
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-3 gap-6 pt-10 text-center text-[10px] text-slate-600 border-t mt-8">
                  <div className="space-y-8">
                    <div className="border-b border-slate-300 w-36 mx-auto"></div>
                    <div>ผู้จัดทำใบสั่งซื้อ</div>
                  </div>
                  <div className="space-y-8">
                    <div className="border-b border-slate-300 w-36 mx-auto"></div>
                    <div>ผู้ตรวจสอบ</div>
                  </div>
                  <div className="space-y-8">
                    <div className="border-b border-slate-300 w-36 mx-auto"></div>
                    <div>ผู้อนุมัติการสั่งซื้อ</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-5 py-2.5 border-t bg-muted/10 shrink-0">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setPrintModalOpen(false)}>
              ปิดหน้าต่าง (F12)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
