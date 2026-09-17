"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  CreditCard,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  Save,
  Loader2,
  RefreshCw,
  Printer,
  Car,
  Wrench,
  Building2,
  Layers,
  FileText,
  CheckCircle2,
  Calendar,
  AlertCircle,
  ExternalLink,
  Monitor,
  FileSpreadsheet,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import {
  exportReportToExcel,
  exportSSR200VoucherPDF,
  exportSSR200VoucherExcel,
  type SSR200VoucherData,
} from "@/lib/report-exporter"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface ArOutstanding {
  company: string
  branch: string
  cust_no: string
  doc_no: string
  cust_name?: string | null
  cust_type?: string | null
  period?: string | null
  dep_code?: string | null
  dep_name?: string | null
  ship_no?: string | null
  ship_name?: string | null
  sales_order?: number | null
  serial_no?: string | null
  doc_date?: string | null
  due_date?: string | null
  doc_type?: string | null
  orig_amt: number
  paid_amt: number
  balance: number
  currency?: string | null
  exchange_rate?: number | null
  amt_cy?: number | null
  status: string
}

interface SummaryData {
  total: { count: number; balance: number }
  by_type: Record<string, { count: number; balance: number; orig_amt: number }>
}

const fmtAmt = (n?: number | null) =>
  (n ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateDMY = (d?: string | null) => {
  if (!d) return "—"
  try {
    const p = parseAS400Date(d)
    if (p) {
      return `${String(p.day).padStart(2, "0")}/${String(p.month).padStart(2, "0")}/${p.yy}`
    }
    const dt = new Date(d)
    if (isNaN(dt.getTime())) return d
    const day = String(dt.getDate()).padStart(2, "0")
    const month = String(dt.getMonth() + 1).padStart(2, "0")
    const year = String(dt.getFullYear()).slice(-2)
    return `${day}/${month}/${year}`
  } catch {
    return d
  }
}

function toIsoDate(val?: string | null): string | null {
  if (!val) return null
  const p = parseAS400Date(val)
  if (p) {
    return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`
  }
  if (val.includes("-")) {
    return val.split("T")[0]
  }
  return null
}

function formatThaiBahtText(num: number): string {
  if (isNaN(num) || num === 0) return "ศูนย์บาทถ้วน"
  const digits = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
  const positions = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]

  const [intPart, decPart] = num.toFixed(2).split(".")
  const intNum = parseInt(intPart, 10)
  if (intNum === 0 && parseInt(decPart, 10) === 0) return "ศูนย์บาทถ้วน"

  let res = ""
  const s = intNum.toString()
  const len = s.length
  for (let i = 0; i < len; i++) {
    const digit = parseInt(s[i], 10)
    const pos = len - i - 1
    if (digit !== 0) {
      if (pos % 6 === 1 && digit === 1 && len > 1) {
        res += "สิบ"
      } else if (pos % 6 === 1 && digit === 2) {
        res += "ยี่สิบ"
      } else if (pos % 6 === 0 && digit === 1 && i > 0 && s[i - 1] !== "0") {
        res += "เอ็ด"
      } else {
        res += digits[digit] + positions[pos % 6]
      }
    }
    if (pos % 6 === 0 && pos > 0 && i < len - 1) {
      res += "ล้าน"
    }
  }
  if (intNum > 0) res += "บาท"
  const dec = parseInt(decPart, 10)
  if (dec === 0) {
    res += "ถ้วน"
  } else {
    const d1 = parseInt(decPart[0], 10)
    const d2 = parseInt(decPart[1], 10)
    if (d1 === 1) res += "สิบ"
    else if (d1 === 2) res += "ยี่สิบ"
    else if (d1 > 2) res += digits[d1] + "สิบ"

    if (d2 === 1 && d1 > 0) res += "เอ็ดสตางค์"
    else if (d2 > 0) res += digits[d2] + "สตางค์"
    else res += "สตางค์"
  }
  return res
}

const getDocTypeInfo = (t?: string | null) => {
  const clean = (t || "").trim()
  if (clean === "115") {
    return {
      label: "115 — ขายรถยนต์",
      shortLabel: "ขายรถยนต์",
      code: "115",
      typeNum: "1",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300",
      icon: Car,
    }
  }
  if (clean === "125") {
    return {
      label: "125 — บริการ",
      shortLabel: "บริการ",
      code: "125",
      typeNum: "2",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300",
      icon: Wrench,
    }
  }
  if (clean === "127") {
    return {
      label: "127 — รายได้ค่าเช่า",
      shortLabel: "ค่าเช่า",
      code: "127",
      typeNum: "3",
      badgeClass: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300",
      icon: Building2,
    }
  }
  return {
    label: clean ? `${clean} — อื่นๆ` : "—",
    shortLabel: clean || "อื่นๆ",
    code: clean,
    typeNum: "1",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
    icon: Layers,
  }
}

const emptyForm = (defaultDocType: string = "115"): Partial<ArOutstanding> => {
  let custType = "1"
  let docType = "115"
  if (defaultDocType === "125") {
    custType = "2"
    docType = "125"
  } else if (defaultDocType === "127") {
    custType = "3"
    docType = "127"
  }

  return {
    company: "99",
    branch: "00",
    cust_no: "",
    doc_no: "",
    cust_name: "",
    cust_type: custType,
    period: "",
    dep_code: "01",
    ship_no: "",
    sales_order: 0,
    serial_no: "",
    doc_date: new Date().toISOString().split("T")[0],
    due_date: new Date().toISOString().split("T")[0],
    doc_type: docType,
    orig_amt: 0,
    paid_amt: 0,
    balance: 0,
    currency: "BHT",
    exchange_rate: 1.0,
    amt_cy: 0,
    status: "A",
  }
}

function rowKey(r: ArOutstanding) {
  return `${r.company}|${r.branch}|${r.cust_no}|${r.doc_no}`
}

export default function SSM200Page() {
  const router = useRouter()
  const [items, setItems] = useState<ArOutstanding[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<ArOutstanding | null>(null)
  const [form, setForm] = useState<Partial<ArOutstanding>>(emptyForm())
  const [error, setError] = useState("")
  const [selected, setSelected] = useState<ArOutstanding | null>(null)
  const PAGE_SIZE = 12

  // Tab State: '115' | '125' | '127' (strictly 3 tabs per AS/400 Screen 2)
  const [activeTab, setActiveTab] = useState<string>("115")
  const [summary, setSummary] = useState<SummaryData | null>(null)

  // Year Filter: '2026' | '2025' | '2024' | '2023' | 'ALL'
  const [selectedYear, setSelectedYear] = useState<string>("2026")

  // Amount Inputs with commas & 2 decimals (per AS/400 EDTCDE)
  const [origAmtStr, setOrigAmtStr] = useState<string>("0.00")
  const [paidAmtStr, setPaidAmtStr] = useState<string>("0.00")

  // F5 (Reprint / Correct Voucher) Modal State
  const [f5Open, setF5Open] = useState(false)
  const [f5Year, setF5Year] = useState("26")
  const [f5DocNo, setF5DocNo] = useState("")
  const [f5CustType, setF5CustType] = useState("1")
  const [f5Error, setF5Error] = useState("")

  // Voucher Print Preview Modal (SSR200 format)
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printItem, setPrintItem] = useState<ArOutstanding | null>(null)
  const [printViewMode, setPrintViewMode] = useState<"official" | "spooled">("official")

  // Computed SSR200 Voucher Data for Export & Display
  const voucherData = useMemo<SSR200VoucherData | null>(() => {
    if (!printItem) return null
    const docType = (printItem.doc_type || "127").trim()
    const docNo = printItem.doc_no || "010001"
    const fullDocNo = `${docType}-${docNo}`
    const dateStr = fmtDateDMY(printItem.doc_date)
    const dueDateStr = fmtDateDMY(printItem.due_date)
    const custCode = printItem.cust_no || "2910006"
    const custName = printItem.cust_name || "บริษัท ระยองอีซูซุ บอดี้ แอนด์ เพ้นท์ จำกัด"
    const custAddr1 = "54/7 หมู่ที่ 3 ตำบลทับมา อำเภอเมืองระยอง จังหวัดระยอง"
    const custAddr2 = "21000"
    const warehouse = "(99-55)"

    let itemCode = "OS-555"
    let descNarration = "ค่าเช่าที่ดินและสิ่งปลูกสร้าง"
    let quantity = "1 เดือน"
    let note = "(00-55)"

    if (docType === "115") {
      itemCode = printItem.serial_no ? printItem.serial_no.slice(0, 10) : "CAR-01"
      descNarration = `ขายรถยนต์ ISUZU D-MAX ${printItem.serial_no ? `(คัน/เครื่อง: ${printItem.serial_no})` : ""}`
      quantity = "1 คัน"
      note = "(00-01)"
    } else if (docType === "125") {
      itemCode = "SVC-01"
      descNarration = "ค่าบริการตรวจเช็คระยะ ซ่อมบำรุงและเปลี่ยนอะไหล่แท้"
      quantity = "1 งาน"
      note = "(00-02)"
    }

    const totalAmt = printItem.orig_amt || 50000.0
    const beforeVat = totalAmt / 1.07
    const vatAmt = totalAmt - beforeVat
    const thaiText = formatThaiBahtText(totalAmt)

    return {
      companyName: "บริษัท ระยองอีซูซุเซลส์ จำกัด",
      companyAddress: "54/3 ม.3 ต.ทับมา อ.เมือง จ.ระยอง 21000",
      companyTaxId: "0215546000153",
      docType,
      docNo,
      fullDocNo,
      dateStr,
      dueDateStr,
      custCode,
      custName,
      custAddr1,
      custAddr2,
      shipTo: custName,
      warehouse,
      department: printItem.dep_code || "01",
      itemCode,
      descNarration,
      quantity,
      unitPrice: totalAmt,
      amount: totalAmt,
      note,
      beforeVat,
      vatAmt,
      totalAmt,
      thaiText,
      viewMode: printViewMode,
    }
  }, [printItem, printViewMode])

  // Fetch summary counts for tabs (supports year filtering)
  const fetchSummary = useCallback(async () => {
    try {
      const p = new URLSearchParams()
      if (selectedYear !== "ALL") p.set("year", selectedYear)
      const res = await fetch(`${API}/api/v1/setup1/ar-outstanding/summary?${p}`)
      if (res.ok) {
        const data = await res.json()
        setSummary(data)
      }
    } catch {
      // ignore summary failure
    }
  }, [selectedYear])

  // Fetch items filtered by activeTab & selectedYear
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      if (selectedYear !== "ALL") params.set("year", selectedYear)
      params.set("doc_type", activeTab)
      const res = await fetch(`${API}/api/v1/setup1/ar-outstanding?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items)
      setTotal(data.total)
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: ArOutstanding) => rowKey(i) === rowKey(prev)) || null
      })
    } catch {
      setError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [page, search, selectedYear, activeTab])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    fetchSummary()
  }, [fetchSummary])

  // Open Add Dialog
  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm(activeTab))
    setOrigAmtStr("0.00")
    setPaidAmtStr("0.00")
    setError("")
    setDialogOpen(true)
  }

  // Open Edit Dialog
  const openEdit = (t: ArOutstanding) => {
    setEditTarget(t)
    setForm({ ...t })
    setOrigAmtStr(fmtAmt(t.orig_amt))
    setPaidAmtStr(fmtAmt(t.paid_amt))
    setError("")
    setDialogOpen(true)
  }

  // Open F5 Modal (Reprint/Correct Voucher)
  const openF5Modal = () => {
    setF5Error("")
    if (selected) {
      setF5DocNo(selected.doc_no || "")
      const dt = (selected.doc_type || "").trim()
      if (dt === "115") setF5CustType("1")
      else if (dt === "125") setF5CustType("2")
      else if (dt === "127") setF5CustType("3")
      else setF5CustType("1")
    } else {
      setF5DocNo("")
      if (activeTab === "125") setF5CustType("2")
      else if (activeTab === "127") setF5CustType("3")
      else setF5CustType("1")
    }
    setF5Year("26")
    setF5Open(true)
  }

  // Handle F5 Correct Action -> Open Edit Modal
  const handleF5Correct = () => {
    if (!f5DocNo.trim()) {
      setF5Error("กรุณากรอกเลขที่ใบกำกับภาษี")
      return
    }
    // Find in existing loaded items or create search target
    const found = items.find(i => i.doc_no.trim() === f5DocNo.trim())
    if (found) {
      setF5Open(false)
      openEdit(found)
    } else {
      // Find via search or open with document number
      setF5Error("กำลังค้นหาข้อมูลในระบบ...")
      fetch(`${API}/api/v1/setup1/ar-outstanding?search=${encodeURIComponent(f5DocNo.trim())}`)
        .then(r => r.json())
        .then(data => {
          if (data.items && data.items.length > 0) {
            setF5Open(false)
            openEdit(data.items[0])
          } else {
            setF5Error(`ไม่พบใบกำกับภาษีเลขที่ ${f5DocNo} ในระบบ`)
          }
        })
        .catch(() => {
          setF5Error("ค้นหาเอกสารล้มเหลว")
        })
    }
  }

  // Handle F5 / F8 Reprint Action -> Open SSR200 Print Modal
  const handleF5Reprint = () => {
    if (!f5DocNo.trim()) {
      setF5Error("กรุณากรอกเลขที่ใบกำกับภาษีที่ต้องการพิมพ์ซ้ำ")
      return
    }
    const found = items.find(i => i.doc_no.trim() === f5DocNo.trim())
    if (found) {
      setPrintItem(found)
      setF5Open(false)
      setPrintModalOpen(true)
    } else {
      setF5Error("กำลังค้นหาข้อมูลเพื่อสั่งพิมพ์...")
      fetch(`${API}/api/v1/setup1/ar-outstanding?search=${encodeURIComponent(f5DocNo.trim())}`)
        .then(r => r.json())
        .then(data => {
          if (data.items && data.items.length > 0) {
            setPrintItem(data.items[0])
            setF5Open(false)
            setPrintModalOpen(true)
          } else {
            setF5Error(`ไม่พบเอกสารเลขที่ ${f5DocNo} สำหรับพิมพ์ซ้ำ`)
          }
        })
        .catch(() => {
          setF5Error("ค้นหาเอกสารล้มเหลว")
        })
    }
  }

  const setF = (k: keyof ArOutstanding, v: any) => setForm(f => ({ ...f, [k]: v }))

  // Customer Type switch in Add/Edit Form
  const handleCustomerTypeChange = (val: string) => {
    let docType = "115"
    if (val === "2") docType = "125"
    if (val === "3") docType = "127"
    setForm(f => ({ ...f, cust_type: val, doc_type: docType }))
  }

  const handleSave = async () => {
    setSaving(true)
    setError("")
    try {
      const url = editTarget
        ? `${API}/api/v1/setup1/ar-outstanding/${editTarget.company}/${editTarget.branch}/${editTarget.cust_no}/${editTarget.doc_no}`
        : `${API}/api/v1/setup1/ar-outstanding`
      const payload = {
        ...form,
        doc_date: toIsoDate(form.doc_date),
        due_date: toIsoDate(form.due_date),
      }
      const res = await fetch(url, {
        method: editTarget ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        let errorMsg = "บันทึกล้มเหลว"
        try {
          const e = await res.json()
          errorMsg = typeof e.detail === "string" ? e.detail : JSON.stringify(e.detail)
        } catch {
          const text = await res.text().catch(() => "")
          errorMsg = text || `เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ (HTTP ${res.status})`
        }
        throw new Error(errorMsg)
      }
      setDialogOpen(false)
      fetchData()
      fetchSummary()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
    } finally {
      setSaving(false)
    }
  }

  // Export Main Table Data to Excel (.csv with UTF-8 BOM)
  const handleExportMainTableExcel = useCallback(() => {
    const tabName =
      activeTab === "115"
        ? "ขายรถยนต์"
        : activeTab === "125"
        ? "บริการ"
        : activeTab === "127"
        ? "รายได้ค่าเช่า"
        : "ทั้งหมด"

    exportReportToExcel({
      reportCode: "SSM200",
      reportTitle: `รายงานยอดค้างชำระลูกหนี้ (A/R Outstanding - ${tabName})`,
      params: {
        "ประเภทลูกหนี้": `${activeTab} — ${tabName}`,
        "คำค้นหา": search || "ทั้งหมด",
      },
      headers: [
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "ประเภท",
        "เลขที่เอกสาร",
        "วันที่เอกสาร",
        "วันครบกำหนด",
        "ยอดเดิม",
        "ชำระแล้ว",
        "ยอดคงค้าง",
        "สถานะ",
      ],
      rows: items.map(t => [
        t.cust_no,
        t.cust_name || "-",
        t.doc_type || "-",
        t.doc_no,
        fmtDateDMY(t.doc_date),
        fmtDateDMY(t.due_date),
        t.orig_amt || 0,
        t.paid_amt || 0,
        t.balance || 0,
        t.status === "A" ? "Active" : "Inactive",
      ]),
      summary: {
        "จำนวนรายการ": `${items.length} รายการ`,
        "ยอดรวมคงค้างทั้งสิ้น": items.reduce((s, i) => s + (i.balance || 0), 0),
      },
    })
  }, [activeTab, search, items])

  // Keyboard Shortcuts (F1, F3, F5, F7, F8, F12, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        openAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (dialogOpen) {
          setDialogOpen(false)
        } else if (f5Open) {
          setF5Open(false)
        } else if (printModalOpen) {
          setPrintModalOpen(false)
        } else {
          router.push("/setup1")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (!dialogOpen && !printModalOpen) {
          openF5Modal()
        }
      } else if (e.key === "F7") {
        e.preventDefault()
        handleExportMainTableExcel()
      } else if (e.key === "F8") {
        if (f5Open) {
          e.preventDefault()
          handleF5Reprint()
        }
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        if (dialogOpen) {
          setDialogOpen(false)
        } else if (f5Open) {
          setF5Open(false)
        } else if (printModalOpen) {
          setPrintModalOpen(false)
        } else {
          router.push("/setup1")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [dialogOpen, f5Open, printModalOpen, f5DocNo, router, selected, activeTab, items, handleExportMainTableExcel])

  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grandBalance = items.reduce((s, i) => s + (i.balance || 0), 0)

  // Tab Badge counts helper (strictly 3 tabs for AS/400 Choices 1, 2, 3)
  const tabCounts = useMemo(() => {
    const byType = summary?.by_type || {}
    return {
      "115": byType["115"]?.count ?? 0,
      "125": byType["125"]?.count ?? 0,
      "127": byType["127"]?.count ?? 0,
    }
  }, [summary])

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] bg-background overflow-hidden space-y-2 pb-1">
      {/* Top Header — SSM200 (AS/400 BIKAM1) */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/20 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-foreground tracking-wide">SSM200</span>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-foreground">
            บันทึก/แก้ไข ยอดค้างชำระลูกหนี้ (BIKAM1)
          </span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">
            Post A/R Header Record To Master File
          </span>
        </div>

        {/* Action Buttons in Header */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200"
            onClick={openF5Modal}
          >
            <Printer className="mr-1.5 h-3.5 w-3.5 text-amber-600" />
            พิมพ์ซ้ำ/แก้ไข Voucher (F5)
          </Button>

          <Button
            size="sm"
            className="h-7 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-sm"
            onClick={openAdd}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            เพิ่มข้อมูล (F1)
          </Button>
        </div>
      </div>

      <Card className="border shadow-sm bg-white dark:bg-slate-900 flex-1 flex flex-col overflow-hidden">
        {/* Card Header with Year Selector, 3 AS/400 Tabs + Search */}
        <CardHeader className="p-3 pb-0 border-b shrink-0 space-y-3">
          <div className="flex flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-teal-500/10 border border-teal-500/20 flex items-center justify-center shrink-0">
                <CreditCard className="h-4 w-4 text-teal-600" />
              </div>
              <div>
                <CardTitle className="text-sm font-bold tracking-tight">
                  บันทึก/แก้ไข ยอดค้างชำระลูกหนี้ (BIKAM1)
                </CardTitle>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  โปรแกรม SSM200 · บริษัท 99 บ.ระยองอีซูซุเซลส์ จก. · สาขา 00 สำนักงานใหญ่
                  <span className="text-amber-600 dark:text-amber-400 font-medium ml-1.5">
                    (ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)
                  </span>
                </p>
              </div>
            </div>

            {/* Year Filter + Search & Refresh */}
            <div className="flex items-center gap-2">
              {/* Year Dropdown Selector */}
              <div className="flex items-center gap-1.5 bg-slate-50/80 dark:bg-slate-800/80 px-2.5 py-1 rounded-md border text-xs shadow-xs">
                <Calendar className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                <span className="text-[11px] font-semibold text-muted-foreground whitespace-nowrap">ปี:</span>
                <select
                  value={selectedYear}
                  onChange={e => {
                    setSelectedYear(e.target.value)
                    setPage(1)
                  }}
                  className="bg-transparent text-xs font-mono font-bold text-slate-900 dark:text-slate-100 outline-none cursor-pointer"
                >
                  <option value="2026">2026 (2569)</option>
                  <option value="2025">2025 (2568)</option>
                  <option value="2024">2024 (2567)</option>
                  <option value="2023">2023 (2566)</option>
                  <option value="ALL">ทุกปี (All Years)</option>
                </select>
              </div>

              <div className="relative w-56 sm:w-64">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหารหัส/ชื่อลูกค้า, เลขที่เอกสาร, แผนก..."
                  className="pl-8 h-7 text-xs bg-slate-50/50 dark:bg-slate-800"
                  value={search}
                  onChange={e => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                />
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={fetchData} title="รีเฟรชข้อมูล">
                <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              </Button>
            </div>
          </div>

          {/* AS/400 3 Choices Tabs (ภาพที่ 2 — strictly 3 tabs, no 'ทั้งหมด') */}
          <div className="flex items-center gap-1.5 border-b pb-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTab("115")
                setPage(1)
              }}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-t-md text-xs font-semibold transition-all border-b-2",
                activeTab === "115"
                  ? "border-blue-600 text-blue-700 bg-blue-50/70 dark:bg-blue-950/40 dark:text-blue-300 shadow-sm"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-slate-50"
              )}
            >
              <Car className="h-3.5 w-3.5" />
              <span>115 — ขายรถยนต์</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-mono bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 font-bold">
                {tabCounts["115"]}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("125")
                setPage(1)
              }}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-t-md text-xs font-semibold transition-all border-b-2",
                activeTab === "125"
                  ? "border-amber-600 text-amber-700 bg-amber-50/70 dark:bg-amber-950/40 dark:text-amber-300 shadow-sm"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-slate-50"
              )}
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>125 — บริการ</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-mono bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 font-bold">
                {tabCounts["125"]}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("127")
                setPage(1)
              }}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-t-md text-xs font-semibold transition-all border-b-2",
                activeTab === "127"
                  ? "border-purple-600 text-purple-700 bg-purple-50/70 dark:bg-purple-950/40 dark:text-purple-300 shadow-sm"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-slate-50"
              )}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>127 — รายได้ค่าเช่า</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-mono bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200 font-bold">
                {tabCounts["127"]}
              </span>
            </button>
          </div>
        </CardHeader>

        <CardContent className="p-0 flex-1 flex flex-col overflow-hidden">
          {/* Main Table Area */}
          <div className="flex-1 overflow-auto">
            <Table className="text-xs">
              <TableHeader className="bg-muted/40 sticky top-0 z-10 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="font-semibold text-foreground w-24">รหัสลูกค้า</TableHead>
                  <TableHead className="font-semibold text-foreground w-24 text-center">ประเภทลูกหนี้</TableHead>
                  <TableHead className="font-semibold text-foreground">ชื่อลูกค้า</TableHead>
                  <TableHead className="font-semibold text-foreground w-32">เลขที่เอกสาร</TableHead>
                  <TableHead className="font-semibold text-foreground w-24 text-center">ประเภทเอกสาร</TableHead>
                  <TableHead className="font-semibold text-foreground w-24 text-center">วันที่ (D/M/Y)</TableHead>
                  <TableHead className="font-semibold text-foreground w-24 text-center">ครบกำหนด</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-28">ยอดเดิม</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-28">ชำระแล้ว</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-28">คงค้าง</TableHead>
                  <TableHead className="font-semibold text-foreground text-center w-20">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-32 text-center text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                        <span>กำลังโหลดข้อมูล SSM200...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-32 text-center text-muted-foreground">
                      ไม่พบข้อมูลยอดค้างชำระในแท็บนี้
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map(t => {
                    const isSel = selected && rowKey(selected) === rowKey(t)
                    const docInfo = getDocTypeInfo(t.doc_type)
                    const DocIcon = docInfo.icon

                    return (
                      <TableRow
                        key={rowKey(t)}
                        onClick={() => setSelected(t)}
                        onDoubleClick={() => openEdit(t)}
                        className={cn(
                          "cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/60",
                          isSel && "bg-teal-50/80 dark:bg-teal-950/40 border-l-4 border-l-teal-600"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {t.cust_no}
                        </TableCell>
                        <TableCell className="text-center">
                          <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium border inline-flex items-center gap-1", docInfo.badgeClass)}>
                            <DocIcon className="h-3 w-3" />
                            {docInfo.shortLabel}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground max-w-[200px] truncate">
                          {t.cust_name || "—"}
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {t.doc_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-[11px] font-bold text-slate-600 dark:text-slate-400">
                          {t.doc_type || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-center text-xs">{fmtDateDMY(t.doc_date)}</TableCell>
                        <TableCell className="font-mono text-center text-xs">{fmtDateDMY(t.due_date)}</TableCell>
                        <TableCell className="text-right font-mono">{fmtAmt(t.orig_amt)}</TableCell>
                        <TableCell className="text-right font-mono text-emerald-700 dark:text-emerald-400">
                          {fmtAmt(t.paid_amt)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                          {fmtAmt(t.balance)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[9px] px-1.5 py-0.5 font-bold border-none",
                              t.status === "A"
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "bg-rose-500/10 text-rose-700 dark:text-rose-400"
                            )}
                          >
                            {t.status === "A" ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}

                {items.length > 0 && (
                  <TableRow className="bg-muted/20 font-bold border-t-2">
                    <TableCell colSpan={7} className="text-right text-xs font-semibold">
                      รวมยอดคงค้างในหน้านี้ ({items.length} รายการ):
                    </TableCell>
                    <TableCell colSpan={2}></TableCell>
                    <TableCell className="text-right font-mono text-rose-600 dark:text-rose-400 font-bold text-sm">
                      {fmtAmt(grandBalance)}
                    </TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer Bar with Action Keys & Pagination */}
          <div className="flex items-center justify-between p-2.5 border-t shrink-0 bg-muted/10">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                className="h-7 text-[11px] font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-sm"
                onClick={openAdd}
              >
                <Plus className="mr-1 h-3 w-3" />
                เพิ่มข้อมูล (F1)
              </Button>

              <Button
                variant="outline"
                size="sm"
                className="h-7 text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200"
                onClick={openF5Modal}
              >
                <Printer className="mr-1 h-3 w-3 text-amber-600" />
                พิมพ์ซ้ำ/แก้ไข Voucher (F5)
              </Button>

              <Button
                variant="outline"
                size="sm"
                className="h-7 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200"
                onClick={handleExportMainTableExcel}
                title="ส่งออกข้อมูลยอดค้างชำระลูกหนี้เป็นไฟล์ Excel (.csv)"
              >
                <FileSpreadsheet className="mr-1 h-3 w-3 text-emerald-600" />
                ส่งออก Excel (F7)
              </Button>

              {selected && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px] font-semibold"
                  onClick={() => openEdit(selected)}
                >
                  แก้ไขแถวที่เลือก (Enter)
                </Button>
              )}
            </div>

            {/* Right: Pagination + ออก (F3) */}
            <div className="flex items-center gap-3">
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground mr-2">
                    แสดง {Math.min((page - 1) * PAGE_SIZE + 1, total)}–{Math.min(page * PAGE_SIZE, total)} จาก {total}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={page <= 1}
                    onClick={() => setPage(p => p - 1)}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-xs px-2 font-medium">
                    {page} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => p + 1)}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs font-medium text-slate-700 dark:text-slate-200"
                onClick={() => router.push("/setup1")}
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Add/Edit Dialog (ตาม Blueprint AS/400 SCRN01 & SCRN02) ─────────── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 pb-2 border-b shrink-0 bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1 rounded-md bg-teal-600 text-white">
                <CreditCard className="h-3.5 w-3.5" />
              </span>
              {editTarget
                ? "แก้ไขยอดค้างชำระลูกหนี้ (SSM200 - Post A/R Header Record)"
                : "เพิ่มยอดค้างชำระลูกหนี้ใหม่ (SSM200 - Post A/R Header Record)"}
            </DialogTitle>
            <DialogDescription className="text-[10px]">
              อ้างอิง Blueprint AS/400 SSM200 (SCRN01 & SCRN02) · บันทึกยอดลูกหนี้ยกมาสู่ BIKAM1
            </DialogDescription>
          </DialogHeader>

          {/* Form Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {error && (
              <div className="p-2.5 text-xs bg-red-50 text-red-700 border border-red-200 rounded-md flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {/* Header: AS/400 Screen 1 (CMP, BRN, Customer Type 1/2/3) */}
            <div className="p-3 bg-muted/20 rounded-lg border space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <Label className="text-[10px] font-semibold text-muted-foreground">รหัสบริษัท (Company)</Label>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Input
                      className="w-14 h-7 text-xs font-mono text-center text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-850 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      value={form.company || "99"}
                      disabled
                    />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      บ. ระยองอีซูซุเซลส์ จก.
                    </span>
                  </div>
                </div>
                <div>
                  <Label className="text-[10px] font-semibold text-muted-foreground">รหัสสาขา (Branch)</Label>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Input
                      className="w-14 h-7 text-xs font-mono text-center text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-850 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      value={form.branch || "00"}
                      disabled
                    />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {form.branch === "01" ? "สาขา 01 (สำนักงานใหญ่)" : "สำนักงานใหญ่"}
                    </span>
                  </div>
                </div>

                {/* Customer Type Selector (1 - ขายรถยนต์, 2 - บริการ, 3 - รายได้ค่าเช่า) */}
                <div className="sm:col-span-2">
                  <Label className="text-[10px] font-semibold text-muted-foreground">
                    ประเภทลูกค้า (Customer Type — 3 ทางเลือก AS/400)
                  </Label>
                  <div className="grid grid-cols-3 gap-1.5 mt-1">
                    <button
                      type="button"
                      disabled={!!editTarget}
                      onClick={() => handleCustomerTypeChange("1")}
                      className={cn(
                        "h-7 text-xs font-medium rounded border transition-colors flex items-center justify-center gap-1",
                        form.cust_type === "1"
                          ? "bg-blue-600 text-white border-blue-600 font-bold"
                          : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                      )}
                    >
                      <Car className="h-3 w-3" />
                      1 - ขายรถยนต์
                    </button>
                    <button
                      type="button"
                      disabled={!!editTarget}
                      onClick={() => handleCustomerTypeChange("2")}
                      className={cn(
                        "h-7 text-xs font-medium rounded border transition-colors flex items-center justify-center gap-1",
                        form.cust_type === "2"
                          ? "bg-amber-600 text-white border-amber-600 font-bold"
                          : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                      )}
                    >
                      <Wrench className="h-3 w-3" />
                      2 - บริการ
                    </button>
                    <button
                      type="button"
                      disabled={!!editTarget}
                      onClick={() => handleCustomerTypeChange("3")}
                      className={cn(
                        "h-7 text-xs font-medium rounded border transition-colors flex items-center justify-center gap-1",
                        form.cust_type === "3"
                          ? "bg-purple-600 text-white border-purple-600 font-bold"
                          : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                      )}
                    >
                      <Building2 className="h-3 w-3" />
                      3 - รายได้ค่าเช่า
                    </button>
                  </div>
                </div>
              </div>

              {/* Extra field for Option 3: Period / Month (PERD#) */}
              {form.cust_type === "3" && (
                <div className="pt-2 border-t flex items-center gap-3">
                  <div className="w-48">
                    <Label className="text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                      งวด/เดือน (MM/YY)
                    </Label>
                    <Input
                      className="h-7 text-xs font-mono"
                      value={form.period || ""}
                      onChange={e => setF("period", e.target.value)}
                      maxLength={5}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground mt-4">
                    เฉพาะประเภทรายได้ค่าเช่า (อ้างอิง AS/400 SCRN01 ฟิลด์ PERD#)
                  </span>
                </div>
              )}
            </div>

            {/* Screen 2 Input Fields */}
            <div className="grid grid-cols-4 gap-3 text-xs">
              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">
                  เลขที่ใบกำกับภาษี / Invoice
                </Label>
                <Input
                  className={cn(
                    "h-7 text-xs font-mono",
                    editTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                  value={form.doc_no || ""}
                  onChange={e => setF("doc_no", e.target.value)}
                  disabled={!!editTarget}
                  maxLength={30}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">รหัสประเภทเอกสาร</Label>
                <Input
                  className="h-7 text-xs font-mono text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  value={form.doc_type || (form.cust_type === "1" ? "115" : form.cust_type === "2" ? "125" : "127")}
                  disabled
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">วันที่เอกสาร (D/M/Y)</Label>
                <AS400DatePicker
                  inputClassName="h-7 text-xs font-mono"
                  value={form.doc_date ? fmtDateDMY(form.doc_date) : ""}
                  onChange={val => setF("doc_date", val || null)}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">รหัสลูกค้า (7 หลัก)</Label>
                <Input
                  className={cn(
                    "h-7 text-xs font-mono",
                    editTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                  value={form.cust_no || ""}
                  onChange={e => setF("cust_no", e.target.value)}
                  disabled={!!editTarget}
                  maxLength={7}
                />
              </div>

              <div className="space-y-1 col-span-3">
                <Label className="text-[10px] font-semibold text-muted-foreground">ชื่อลูกค้า</Label>
                <Input
                  className="h-7 text-xs"
                  value={form.cust_name || ""}
                  onChange={e => setF("cust_name", e.target.value)}
                  maxLength={50}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">ส่งสินค้าให้ (Ship To)</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.ship_no || ""}
                  onChange={e => setF("ship_no", e.target.value)}
                  maxLength={7}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">รหัสแผนก</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.dep_code || "01"}
                  onChange={e => setF("dep_code", e.target.value)}
                  maxLength={4}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">เลขที่ใบสั่งขาย</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  type="number"
                  value={form.sales_order || 0}
                  onFocus={e => e.target.select()}
                  onChange={e => setF("sales_order", Number(e.target.value) || 0)}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">วันครบกำหนด (D/M/Y)</Label>
                <AS400DatePicker
                  inputClassName="h-7 text-xs font-mono"
                  value={form.due_date ? fmtDateDMY(form.due_date) : ""}
                  onChange={val => setF("due_date", val || null)}
                />
              </div>

              <div className="space-y-1 col-span-4">
                <Label className="text-[10px] font-semibold text-muted-foreground">
                  หมายเลขเครื่อง / ตัวถัง (Engine / Serial)
                </Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.serial_no || ""}
                  onChange={e => setF("serial_no", e.target.value)}
                  maxLength={30}
                />
              </div>

              {/* Amounts Section with AS/400 Edit Code (Commas & 2 Decimals) */}
              <div className="col-span-4 grid grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg border">
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ยอดเดิม (บาท)</Label>
                  <Input
                    className="h-7 text-xs text-right font-mono font-medium bg-white dark:bg-slate-800"
                    type="text"
                    value={origAmtStr}
                    onFocus={e => e.target.select()}
                    onChange={e => {
                      const raw = e.target.value
                      setOrigAmtStr(raw)
                      const num = parseFloat(raw.replace(/,/g, "")) || 0
                      setForm(f => ({ ...f, orig_amt: num, balance: num - (f.paid_amt || 0) }))
                    }}
                    onBlur={() => {
                      const num = parseFloat(origAmtStr.replace(/,/g, "")) || 0
                      setOrigAmtStr(fmtAmt(num))
                      setForm(f => ({ ...f, orig_amt: num, balance: num - (f.paid_amt || 0) }))
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ชำระแล้ว (บาท)</Label>
                  <Input
                    className="h-7 text-xs text-right font-mono font-medium text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-800"
                    type="text"
                    value={paidAmtStr}
                    onFocus={e => e.target.select()}
                    onChange={e => {
                      const raw = e.target.value
                      setPaidAmtStr(raw)
                      const num = parseFloat(raw.replace(/,/g, "")) || 0
                      setForm(f => ({ ...f, paid_amt: num, balance: (f.orig_amt || 0) - num }))
                    }}
                    onBlur={() => {
                      const num = parseFloat(paidAmtStr.replace(/,/g, "")) || 0
                      setPaidAmtStr(fmtAmt(num))
                      setForm(f => ({ ...f, paid_amt: num, balance: (f.orig_amt || 0) - num }))
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">
                    ยอดคงค้าง (คำนวณอัตโนมัติ)
                  </Label>
                  <Input
                    className="h-7 text-xs text-right font-mono font-bold text-rose-600 dark:text-rose-400 bg-slate-100 dark:bg-slate-800/80 cursor-not-allowed [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    type="text"
                    value={fmtAmt(form.balance)}
                    readOnly
                    disabled
                  />
                </div>
              </div>

              {/* Currency & Activity */}
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">สกุลเงิน</Label>
                <Input
                  className="h-7 text-xs font-mono text-center font-bold"
                  value={form.currency || "BHT"}
                  onChange={e => setF("currency", e.target.value)}
                  maxLength={3}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">อัตราแลกเปลี่ยน</Label>
                <Input
                  className="h-7 text-xs font-mono text-right"
                  type="number"
                  step={0.0001}
                  value={form.exchange_rate ?? 1.0}
                  onFocus={e => e.target.select()}
                  onChange={e => setF("exchange_rate", Number(e.target.value) || 1.0)}
                />
              </div>

              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">
                  สถานะเอกสาร (Record Activity - A/I)
                </Label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setF("status", "A")}
                    className={cn(
                      "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                      form.status === "A"
                        ? "bg-emerald-600 text-white border-emerald-600 font-bold"
                        : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                    )}
                  >
                    Active (A - ใช้งาน)
                  </button>
                  <button
                    type="button"
                    onClick={() => setF("status", "I")}
                    className={cn(
                      "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                      form.status === "I"
                        ? "bg-rose-600 text-white border-rose-600 font-bold"
                        : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                    )}
                  >
                    Inactive (I - ปิดใช้งาน)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <DialogFooter className="p-3 border-t bg-muted/10 shrink-0 flex justify-between items-center sm:justify-between">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-semibold"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              <X className="mr-1 h-3 w-3" />
              ยกเลิก (F12)
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />}
              บันทึกข้อมูล (Enter)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── F5 Modal: Reprint / Correct Voucher (ตามแบบ AS/400 SCRN04) ─────── */}
      <Dialog open={f5Open} onOpenChange={setF5Open}>
        <DialogContent className="max-w-xl p-0 overflow-hidden flex flex-col">
          <DialogHeader className="p-4 pb-2 border-b bg-amber-50/70 dark:bg-amber-950/40 shrink-0">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-amber-950 dark:text-amber-100">
              <Printer className="h-4 w-4 text-amber-700" />
              พิมพ์ซ้ำ / แก้ไขเอกสาร Voucher (SSM200 - F5)
            </DialogTitle>
            <DialogDescription className="text-[10px] text-amber-800 dark:text-amber-300">
              อ้างอิง AS/400 Screen 4 (SCRN04) · พิมพ์ซ้ำ (Reprint Voucher SSR200) หรือดึงข้อมูลกลับมาแก้ไข (Correct Voucher)
            </DialogDescription>
          </DialogHeader>

          <div className="p-4 space-y-4 text-xs">
            {f5Error && (
              <div className="p-2.5 text-xs bg-red-50 text-red-700 border border-red-200 rounded-md flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{f5Error}</span>
              </div>
            )}

            <div className="p-3 bg-muted/30 rounded-lg border space-y-2">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-semibold text-muted-foreground block">รหัสบริษัท (Company)</span>
                  <span className="font-mono font-bold text-red-700">99 — บ.ระยองอีซูซุเซลส์ จก.</span>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-muted-foreground block">รหัสสาขา (Branch)</span>
                  <span className="font-mono font-bold text-red-700">00 — สำนักงานใหญ่</span>
                </div>
              </div>
            </div>

            {/* Customer Type */}
            <div className="space-y-1">
              <Label className="text-[10px] font-semibold text-muted-foreground">
                ประเภทลูกค้า / ธุรกรรม (Customer Type)
              </Label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setF5CustType("1")}
                  className={cn(
                    "h-7 text-xs font-medium rounded border transition-colors flex items-center justify-center gap-1",
                    f5CustType === "1"
                      ? "bg-blue-600 text-white border-blue-600 font-bold"
                      : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                  )}
                >
                  <Car className="h-3 w-3" />
                  1 - ขายรถยนต์ (115)
                </button>
                <button
                  type="button"
                  onClick={() => setF5CustType("2")}
                  className={cn(
                    "h-7 text-xs font-medium rounded border transition-colors flex items-center justify-center gap-1",
                    f5CustType === "2"
                      ? "bg-amber-600 text-white border-amber-600 font-bold"
                      : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                  )}
                >
                  <Wrench className="h-3 w-3" />
                  2 - บริการ (125)
                </button>
                <button
                  type="button"
                  onClick={() => setF5CustType("3")}
                  className={cn(
                    "h-7 text-xs font-medium rounded border transition-colors flex items-center justify-center gap-1",
                    f5CustType === "3"
                      ? "bg-purple-600 text-white border-purple-600 font-bold"
                      : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                  )}
                >
                  <Building2 className="h-3 w-3" />
                  3 - ค่าเช่า (127)
                </button>
              </div>
            </div>

            {/* Year / Tax Invoice Number according to SCRN04: [ YAR# 2Y ] / [ DOC# 15A ] */}
            <div className="space-y-1">
              <Label className="text-[10px] font-semibold text-muted-foreground">
                ปีเอกสาร / เลขที่ใบกำกับภาษี (Enter Tax Invoice Number)
              </Label>
              <div className="flex items-center gap-2">
                <div className="w-16">
                  <Input
                    className="h-8 text-xs font-mono text-center font-bold"
                    value={f5Year}
                    onChange={e => setF5Year(e.target.value)}
                    maxLength={2}
                    title="ปีเอกสาร พ.ศ. 2 ตัวท้าย (เช่น 26)"
                  />
                </div>
                <span className="font-bold text-slate-400">/</span>
                <div className="flex-1">
                  <Input
                    className="h-8 text-xs font-mono font-bold"
                    value={f5DocNo}
                    onChange={e => setF5DocNo(e.target.value)}
                    maxLength={15}
                    placeholder="ระบุเลขที่เอกสาร เช่น 010011"
                    autoFocus
                  />
                </div>
              </div>
            </div>

            {/* If a row is selected or matched, preview summary */}
            {selected && selected.doc_no.trim() === f5DocNo.trim() && (
              <div className="p-3 bg-teal-50/70 dark:bg-teal-950/40 rounded-lg border border-teal-200 text-xs space-y-1">
                <div className="flex items-center justify-between font-semibold text-teal-900 dark:text-teal-200">
                  <span>ข้อมูลเอกสารที่เลือก:</span>
                  <Badge variant="outline" className="bg-white text-teal-800">
                    {selected.doc_type || "115"}
                  </Badge>
                </div>
                <div className="text-muted-foreground">
                  ลูกค้า: <span className="font-mono font-bold text-foreground">{selected.cust_no}</span> — {selected.cust_name || "—"}
                </div>
                <div className="flex justify-between font-mono pt-1 border-t border-teal-100">
                  <span>ยอดเดิม: {fmtAmt(selected.orig_amt)} บาท</span>
                  <span className="font-bold text-rose-600">คงค้าง: {fmtAmt(selected.balance)} บาท</span>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="p-3 border-t bg-muted/10 shrink-0 flex justify-between items-center sm:justify-between">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-semibold"
              onClick={() => setF5Open(false)}
            >
              <X className="mr-1 h-3 w-3" />
              ยกเลิก (F12)
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300"
                onClick={handleF5Reprint}
              >
                <Printer className="mr-1 h-3 w-3 text-amber-700" />
                พิมพ์ซ้ำ Voucher (F8)
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white"
                onClick={handleF5Correct}
              >
                แก้ไขเอกสารนี้ (Enter)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── SSR200 Voucher Print Modal (อ้างอิง AS/400 Spooled File SSR200P 100%) ── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden flex flex-col max-h-[95vh]">
          <DialogHeader className="p-3 pb-2 border-b shrink-0 bg-slate-50 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-sm font-bold flex items-center gap-2">
                <FileText className="h-4 w-4 text-teal-600" />
                <span>รายงานใบแจ้งหนี้ / ใบสำคัญลูกหนี้ (SSR200 - SSR200P)</span>
              </DialogTitle>

              {/* View Mode Toggle + Export Excel + Print/PDF Button */}
              <div className="flex items-center gap-2">
                <div className="bg-slate-200 dark:bg-slate-800 p-0.5 rounded-md flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPrintViewMode("official")}
                    className={cn(
                      "px-2 py-1 text-xs font-semibold rounded transition-colors flex items-center gap-1",
                      printViewMode === "official"
                        ? "bg-white text-slate-900 dark:bg-slate-700 dark:text-white shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <FileText className="h-3 w-3" />
                    ฟอร์มเอกสารพิมพ์
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintViewMode("spooled")}
                    className={cn(
                      "px-2 py-1 text-xs font-semibold rounded transition-colors flex items-center gap-1",
                      printViewMode === "spooled"
                        ? "bg-emerald-800 text-emerald-100 shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Monitor className="h-3 w-3" />
                    จอเขียว AS/400 (SSR200P)
                  </button>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200"
                  onClick={() => voucherData && exportSSR200VoucherExcel(voucherData)}
                  title="ส่งออกเอกสารเป็นไฟล์ Excel (.csv)"
                >
                  <FileSpreadsheet className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                  ส่งออก Excel
                </Button>

                <Button
                  size="sm"
                  className="h-7 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white"
                  onClick={() => voucherData && exportSSR200VoucherPDF(voucherData)}
                  title="พิมพ์เอกสาร หรือบันทึกเป็นไฟล์ PDF"
                >
                  <Printer className="mr-1 h-3.5 w-3.5" />
                  พิมพ์ / บันทึก PDF
                </Button>
              </div>
            </div>
          </DialogHeader>

          {printItem && (() => {
            const docType = (printItem.doc_type || "127").trim()
            const docNo = printItem.doc_no || "010001"
            const fullDocNo = `${docType}-${docNo}`
            const dateStr = fmtDateDMY(printItem.doc_date)
            const dueDateStr = fmtDateDMY(printItem.due_date)
            const custCode = printItem.cust_no || "2910006"
            const custName = printItem.cust_name || "บริษัท ระยองอีซูซุ บอดี้ แอนด์ เพ้นท์ จำกัด"
            const custAddr1 = "54/7 หมู่ที่ 3 ตำบลทับมา อำเภอเมืองระยอง จังหวัดระยอง"
            const custAddr2 = "21000"
            const warehouse = "(99-55)"

            // Item Code and Narration according to AS/400 Spooled file SSR200P
            let itemCode = "OS-555"
            let descNarration = "ค่าเช่าที่ดินและสิ่งปลูกสร้าง"
            let quantity = "1 เดือน"
            let note = "(00-55)"

            if (docType === "115") {
              itemCode = printItem.serial_no ? printItem.serial_no.slice(0, 10) : "CAR-01"
              descNarration = `ขายรถยนต์ ISUZU D-MAX ${printItem.serial_no ? `(คัน/เครื่อง: ${printItem.serial_no})` : ""}`
              quantity = "1 คัน"
              note = "(00-01)"
            } else if (docType === "125") {
              itemCode = "SVC-01"
              descNarration = "ค่าบริการตรวจเช็คระยะ ซ่อมบำรุงและเปลี่ยนอะไหล่แท้"
              quantity = "1 งาน"
              note = "(00-02)"
            }

            const totalAmt = printItem.orig_amt || 50000.0
            const beforeVat = totalAmt / 1.07
            const vatAmt = totalAmt - beforeVat
            const thaiText = formatThaiBahtText(totalAmt)

            return (
              <div id="printable-area" className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-100 dark:bg-slate-950">
                {printViewMode === "official" ? (
                  /* ── View 1: Official Printable Document Form (SSR200P) ── */
                  <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-6 space-y-4 shadow-sm font-sans text-xs">
                    {/* Header Row */}
                    <div className="flex items-start justify-between border-b pb-4">
                      <div>
                        <h2 className="font-bold text-base text-slate-900 dark:text-white">
                          บริษัท ระยองอีซูซุเซลส์ จำกัด
                        </h2>
                        <p className="text-slate-600 dark:text-slate-300 text-xs">
                          54/3 ม.3 ต.ทับมา อ.เมือง จ.ระยอง 21000
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 text-xs">
                          เลขประจำตัวผู้เสียภาษี 0215546000153
                        </p>
                      </div>

                      <div className="text-center px-4">
                        <h1 className="text-lg font-bold tracking-wider text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-white pb-0.5">
                          ใบแจ้งหนี้
                        </h1>
                        <p className="text-[10px] text-muted-foreground mt-1">INVOICE</p>
                      </div>

                      <div className="text-right">
                        <p className="font-mono text-[11px] text-muted-foreground">
                          วันที่พิมพ์: 26/09/17  10:37:06
                        </p>
                        <div className="mt-1 border border-slate-300 dark:border-slate-700 rounded overflow-hidden text-left font-mono">
                          <div className="grid grid-cols-2 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 border-b border-slate-200 dark:border-slate-700">
                            <span className="text-muted-foreground font-sans">No.</span>
                            <span className="font-bold text-slate-900 dark:text-white">{fullDocNo}</span>
                          </div>
                          <div className="grid grid-cols-2 px-2 py-0.5 border-b border-slate-200 dark:border-slate-700">
                            <span className="text-muted-foreground font-sans">Date</span>
                            <span>{dateStr}</span>
                          </div>
                          <div className="grid grid-cols-2 px-2 py-0.5">
                            <span className="text-muted-foreground font-sans">Due Date</span>
                            <span className="font-semibold text-rose-600">{dueDateStr}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Customer Box (ตาม Header กรอบซ้าย กลาง ขวา ของ SSR200P) */}
                    <div className="border border-slate-300 dark:border-slate-700 rounded grid grid-cols-12 overflow-hidden">
                      <div className="col-span-5 p-2.5 border-r border-slate-200 dark:border-slate-700 space-y-1">
                        <span className="text-[10px] text-muted-foreground block font-semibold">ชื่อและที่อยู่ลูกค้า:</span>
                        <p className="font-bold text-slate-900 dark:text-white">{custName}</p>
                        <p className="text-slate-600 dark:text-slate-300 text-[11px]">{custAddr1}</p>
                        <p className="text-slate-600 dark:text-slate-300 text-[11px]">{custAddr2}</p>
                      </div>
                      <div className="col-span-4 p-2.5 border-r border-slate-200 dark:border-slate-700 space-y-2">
                        <div>
                          <span className="text-[10px] text-muted-foreground block font-semibold">Cust. Code (รหัสลูกค้า):</span>
                          <span className="font-mono font-bold text-teal-700 dark:text-teal-400">{custCode}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block font-semibold">Ship To (สถานที่ส่งสินค้า):</span>
                          <span className="text-[11px] text-slate-700 dark:text-slate-300">{custName}</span>
                        </div>
                      </div>
                      <div className="col-span-3 p-2.5 space-y-1 bg-slate-50/50 dark:bg-slate-800/50">
                        <span className="text-[10px] text-muted-foreground block font-semibold">Warehouse (คลังสินค้า):</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{warehouse}</span>
                        <p className="text-[10px] text-muted-foreground pt-1">
                          แผนก: {printItem.dep_code || "01"}
                        </p>
                      </div>
                    </div>

                    {/* 7 Columns Table (ตาม SSR200P DET#3 เป๊ะๆ) */}
                    <div className="border border-slate-300 dark:border-slate-700 rounded overflow-hidden">
                      <Table className="text-xs">
                        <TableHeader className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-b border-slate-300">
                          <TableRow>
                            <TableHead className="w-12 text-center font-bold">No.</TableHead>
                            <TableHead className="w-28 font-bold">Item Code</TableHead>
                            <TableHead className="font-bold">Description Narration</TableHead>
                            <TableHead className="w-24 text-center font-bold">Quantity</TableHead>
                            <TableHead className="w-28 text-right font-bold">Unit Price</TableHead>
                            <TableHead className="w-28 text-right font-bold">Amount</TableHead>
                            <TableHead className="w-20 text-center font-bold">Note</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          <TableRow className="border-b border-slate-200 dark:border-slate-800">
                            <TableCell className="text-center font-mono font-semibold">1</TableCell>
                            <TableCell className="font-mono font-bold text-teal-700 dark:text-teal-400">{itemCode}</TableCell>
                            <TableCell className="font-medium">{descNarration}</TableCell>
                            <TableCell className="text-center font-mono">{quantity}</TableCell>
                            <TableCell className="text-right font-mono">{fmtAmt(totalAmt)}</TableCell>
                            <TableCell className="text-right font-mono font-bold">{fmtAmt(totalAmt)}</TableCell>
                            <TableCell className="text-center font-mono text-muted-foreground">{note}</TableCell>
                          </TableRow>

                          {/* Empty lines to simulate printed invoice height */}
                          <TableRow className="border-none">
                            <TableCell colSpan={7} className="h-16"></TableCell>
                          </TableRow>

                          {/* Before VAT & VAT 7% Rows (ตาม SSR200P TOT0) */}
                          <TableRow className="border-t border-slate-200 bg-slate-50/50 dark:bg-slate-850">
                            <TableCell colSpan={4} className="border-r border-slate-200"></TableCell>
                            <TableCell className="text-right font-semibold text-slate-700 dark:text-slate-300">Before V.A.T.</TableCell>
                            <TableCell className="text-right font-mono font-medium">{fmtAmt(beforeVat)}</TableCell>
                            <TableCell></TableCell>
                          </TableRow>
                          <TableRow className="border-t border-slate-200 bg-slate-50/50 dark:bg-slate-850">
                            <TableCell colSpan={4} className="border-r border-slate-200"></TableCell>
                            <TableCell className="text-right font-semibold text-slate-700 dark:text-slate-300">V.A.T. 7%</TableCell>
                            <TableCell className="text-right font-mono font-medium">{fmtAmt(vatAmt)}</TableCell>
                            <TableCell></TableCell>
                          </TableRow>

                          {/* Total Row with Thai Baht Text (ตาม SSR200P TOT1 & TOT2) */}
                          <TableRow className="border-t-2 border-slate-300 bg-slate-100/70 dark:bg-slate-800">
                            <TableCell colSpan={4} className="font-bold text-teal-800 dark:text-teal-300 pl-4 border-r border-slate-200">
                              ( {thaiText} )
                            </TableCell>
                            <TableCell className="text-right font-bold text-slate-900 dark:text-white text-sm">Total</TableCell>
                            <TableCell className="text-right font-mono font-bold text-sm text-slate-900 dark:text-white">{fmtAmt(totalAmt)}</TableCell>
                            <TableCell></TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>

                    {/* 3 Signatures (ตาม SSR200P TOT6 บรรทัด 404-416) */}
                    <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs text-slate-700 dark:text-slate-300">
                      <div className="space-y-1">
                        <div className="border-b border-dashed border-slate-400 pb-8 mb-2"></div>
                        <p className="font-semibold">Prepare By</p>
                        <p className="text-[10px] text-muted-foreground">(ผู้จัดทำ)</p>
                      </div>
                      <div className="space-y-1">
                        <div className="border-b border-dashed border-slate-400 pb-8 mb-2"></div>
                        <p className="font-semibold">Approve By</p>
                        <p className="text-[10px] text-muted-foreground">(ผู้อนุมัติ)</p>
                      </div>
                      <div className="space-y-1">
                        <div className="border-b border-dashed border-slate-400 pb-8 mb-2"></div>
                        <p className="font-semibold">Receive By</p>
                        <p className="text-[10px] text-muted-foreground">(ผู้รับสินค้า / ผู้รับบริการ)</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* ── View 2: AS/400 Spooled File Green Screen View (ตรงตามรูปภาพ 100%) ── */
                  <div className="bg-black text-green-400 font-mono text-[11px] leading-relaxed p-4 rounded-lg border-2 border-green-800 overflow-x-auto shadow-2xl select-text">
                    <div className="flex justify-between border-b border-green-900 pb-1 mb-2 text-green-300">
                      <div>
                        <span>Display Spooled File</span><br />
                        <span>File . . . . . :   SSR200P</span><br />
                        <span>Control  . . . :   ____________________</span><br />
                        <span>Find . . . . . :   ____________________</span>
                      </div>
                      <div className="text-right">
                        <span>Page/Line   1/2</span><br />
                        <span>Columns     1 - 130</span>
                      </div>
                    </div>

                    <pre className="text-green-400 font-mono whitespace-pre">
{`*...+....1....+....2....+....3....+....4....+....5....+....6....+....7....+....8....+....9....+....0....+....1....+....2....+...3
บริษัท ระยองอีซูซุเซลส์ จำกัด                          ใบแจ้งหนี้                                    26/09/17  10:37:06
54/3 ม.3 ต.ทับมา อ.เมือง จ.ระยอง 21000       +--------------+------------------------------------+
เลขประจำตัวผู้เสียภาษี 0215546000153          | Due Date     | No.      ${fullDocNo.padEnd(26, ' ')}|
                                             |              | Date     ${dateStr.padEnd(26, ' ')}|
+--------------------------------------------+--------------+------------------------------------+-----------+
| ${custName.padEnd(42, ' ')} | Cust. Code   | Ship To                            | Warehouse |
| ${custAddr1.padEnd(42, ' ')} | ${custCode.padEnd(12, ' ')} | ${custName.slice(0, 34).padEnd(35, ' ')}| ${warehouse.padEnd(10, ' ')}|
| ${custAddr2.padEnd(42, ' ')} |              |                                    |           |
+---+---------------+------------------------+--------------+-------------+----------------------+-----------+
|No.| Item Code     | Description Narration  | Quantity     | Unit Price  | Amount               | Note      |
+---+---------------+------------------------+--------------+-------------+----------------------+-----------+
| 1 | ${itemCode.padEnd(14, ' ')}| ${descNarration.padEnd(23, ' ')}| ${quantity.padEnd(13, ' ')}|${fmtAmt(totalAmt).padStart(12, ' ')} |${fmtAmt(totalAmt).padStart(21, ' ')} | ${note.padEnd(10, ' ')}|
+---+---------------+------------------------+--------------+-------------+----------------------+-----------+
|                   | Before V.A.T.          |              |             |${fmtAmt(beforeVat).padStart(21, ' ')} |           |
|                   | V.A.T. 7%              |              |             |${fmtAmt(vatAmt).padStart(21, ' ')} |           |
+---+---------------+------------------------+--------------+-------------+----------------------+-----------+
| ( ${thaiText.slice(0, 40).padEnd(41, ' ')} ) | Total        |             |${fmtAmt(totalAmt).padStart(21, ' ')} |           |
+--------------------------------------------+--------------+-------------+----------------------+-----------+

       ______________________________           ______________________________           ______________________________
                 Prepare By                                Approve By                               Receive By

                                                                                                    More...
F3=Exit   F12=Cancel   F19=Left   F20=Right   F24=More keys`}
                    </pre>
                  </div>
                )}
              </div>
            )
          })()}

          <DialogFooter className="p-3 border-t bg-muted/10 shrink-0 flex justify-between items-center sm:justify-between">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-semibold"
              onClick={() => setPrintModalOpen(false)}
            >
              <X className="mr-1 h-3 w-3" />
              ปิด (F12)
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200"
                onClick={() => voucherData && exportSSR200VoucherExcel(voucherData)}
                title="ส่งออกเอกสารเป็นไฟล์ Excel (.csv)"
              >
                <FileSpreadsheet className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                ส่งออก Excel
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white"
                onClick={() => voucherData && exportSSR200VoucherPDF(voucherData)}
                title="พิมพ์เอกสาร หรือบันทึกเป็นไฟล์ PDF"
              >
                <Printer className="mr-1 h-3 w-3" />
                พิมพ์เอกสาร / บันทึก PDF (SSR200)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
