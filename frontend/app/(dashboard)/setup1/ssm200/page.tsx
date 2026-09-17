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
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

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
    const dt = new Date(d)
    if (isNaN(dt.getTime())) return d
    const day = String(dt.getDate()).padStart(2, "0")
    const month = String(dt.getMonth() + 1).padStart(2, "0")
    const year = dt.getFullYear()
    return `${day}/${month}/${year}`
  } catch {
    return d
  }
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

  // Tab State: '115' | '125' | '127' | 'ALL'
  const [activeTab, setActiveTab] = useState<string>("115")
  const [summary, setSummary] = useState<SummaryData | null>(null)

  // F5 (Reprint / Correct Voucher) Modal State
  const [f5Open, setF5Open] = useState(false)
  const [f5Year, setF5Year] = useState("26")
  const [f5DocNo, setF5DocNo] = useState("")
  const [f5CustType, setF5CustType] = useState("1")
  const [f5Error, setF5Error] = useState("")

  // Voucher Print Preview Modal (SSR200 format)
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printItem, setPrintItem] = useState<ArOutstanding | null>(null)

  // Fetch summary counts for tabs
  const fetchSummary = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/v1/setup1/ar-outstanding/summary`)
      if (res.ok) {
        const data = await res.json()
        setSummary(data)
      }
    } catch {
      // ignore summary failure
    }
  }, [])

  // Fetch items filtered by activeTab
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      if (activeTab !== "ALL") {
        params.set("doc_type", activeTab)
      }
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
  }, [page, search, activeTab])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    fetchSummary()
  }, [fetchSummary])

  // Open Add Dialog
  const openAdd = () => {
    setEditTarget(null)
    const initialDocType = activeTab === "ALL" ? "115" : activeTab
    setForm(emptyForm(initialDocType))
    setError("")
    setDialogOpen(true)
  }

  // Open Edit Dialog
  const openEdit = (t: ArOutstanding) => {
    setEditTarget(t)
    setForm({ ...t })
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
      const res = await fetch(url, {
        method: editTarget ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      if (!res.ok) {
        const e = await res.json()
        throw new Error(e.detail || "บันทึกล้มเหลว")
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

  // Keyboard Shortcuts (F1, F3, F5, F8, F12, Esc)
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
  }, [dialogOpen, f5Open, printModalOpen, f5DocNo, router, selected, activeTab, items])

  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grandBalance = items.reduce((s, i) => s + (i.balance || 0), 0)

  // Tab Badge counts helper
  const tabCounts = useMemo(() => {
    const byType = summary?.by_type || {}
    const c115 = byType["115"]?.count ?? 0
    const c125 = byType["125"]?.count ?? 0
    const c127 = byType["127"]?.count ?? 0
    const allCount = summary?.total?.count ?? total
    return {
      "115": c115,
      "125": c125,
      "127": c127,
      ALL: allCount,
    }
  }, [summary, total])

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
            className="h-7 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white"
            onClick={openAdd}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            เพิ่มข้อมูล (F1)
          </Button>
        </div>
      </div>

      <Card className="border shadow-sm bg-white dark:bg-slate-900 flex-1 flex flex-col overflow-hidden">
        {/* Card Header with 3 AS/400 Tabs + Search */}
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

            {/* Search & Refresh */}
            <div className="flex items-center gap-2">
              <div className="relative w-64 sm:w-72">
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

          {/* AS/400 3 Choices Tabs (ภาพที่ 2) + ทั้งหมด */}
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

            <button
              type="button"
              onClick={() => {
                setActiveTab("ALL")
                setPage(1)
              }}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-t-md text-xs font-semibold transition-all border-b-2",
                activeTab === "ALL"
                  ? "border-slate-800 text-slate-900 bg-slate-100 dark:border-slate-300 dark:text-white dark:bg-slate-800 shadow-sm"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-slate-50"
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>ทั้งหมด</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-mono bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200 font-bold">
                {tabCounts.ALL}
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
                  <Label className="text-[10px] font-semibold text-muted-foreground">รหัสบริษัท</Label>
                  <Input
                    className="h-7 text-xs font-mono text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    value={form.company || "99"}
                    disabled
                  />
                  <span className="text-[9px] text-muted-foreground">บ.ระยองอีซูซุเซลส์ จก.</span>
                </div>
                <div>
                  <Label className="text-[10px] font-semibold text-muted-foreground">รหัสสาขา</Label>
                  <Input
                    className="h-7 text-xs font-mono text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    value={form.branch || "00"}
                    disabled
                  />
                  <span className="text-[9px] text-muted-foreground">สำนักงานใหญ่</span>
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
                <Input
                  className="h-7 text-xs font-mono"
                  type="date"
                  value={form.doc_date ? form.doc_date.split("T")[0] : ""}
                  onChange={e => setF("doc_date", e.target.value || null)}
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
                <Input
                  className="h-7 text-xs font-mono"
                  type="date"
                  value={form.due_date ? form.due_date.split("T")[0] : ""}
                  onChange={e => setF("due_date", e.target.value || null)}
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

              {/* Amounts Section */}
              <div className="col-span-4 grid grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg border">
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ยอดเดิม (บาท)</Label>
                  <Input
                    className="h-7 text-xs text-right font-mono font-medium"
                    type="number"
                    step={0.01}
                    value={form.orig_amt ?? 0}
                    onFocus={e => e.target.select()}
                    onChange={e => {
                      const v = Number(e.target.value) || 0
                      setForm(f => ({ ...f, orig_amt: v, balance: v - (f.paid_amt || 0) }))
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ชำระแล้ว (บาท)</Label>
                  <Input
                    className="h-7 text-xs text-right font-mono font-medium text-emerald-700 dark:text-emerald-400"
                    type="number"
                    step={0.01}
                    value={form.paid_amt ?? 0}
                    onFocus={e => e.target.select()}
                    onChange={e => {
                      const v = Number(e.target.value) || 0
                      setForm(f => ({ ...f, paid_amt: v, balance: (f.orig_amt || 0) - v }))
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">
                    ยอดคงค้าง (คำนวณอัตโนมัติ)
                  </Label>
                  <Input
                    className="h-7 text-xs text-right font-mono font-bold text-rose-600 dark:text-rose-400 bg-white dark:bg-slate-800"
                    type="number"
                    step={0.01}
                    value={form.balance ?? 0}
                    readOnly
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

      {/* ── SSR200 Voucher Print Modal ────────────────────────────────────── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-2xl p-0 overflow-hidden flex flex-col max-h-[90vh]">
          <DialogHeader className="p-4 pb-2 border-b shrink-0 bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-teal-600" />
                ใบสำคัญรับชำระ / ใบกำกับภาษีลูกหนี้ (SSR200 - A/R Voucher)
              </span>
              <Button
                size="sm"
                className="h-7 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
                onClick={() => window.print()}
              >
                <Printer className="mr-1 h-3.5 w-3.5" />
                สั่งพิมพ์ (Print)
              </Button>
            </DialogTitle>
          </DialogHeader>

          {printItem && (
            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-white dark:bg-slate-950 font-sans text-xs">
              {/* Printable Voucher Paper Layout */}
              <div className="border border-slate-300 dark:border-slate-800 rounded-lg p-5 space-y-4 shadow-sm bg-white dark:bg-slate-900">
                {/* Header */}
                <div className="flex items-start justify-between border-b pb-3">
                  <div>
                    <h3 className="font-bold text-sm text-foreground">บริษัท ระยองอีซูซุเซลส์ จำกัด</h3>
                    <p className="text-[11px] text-muted-foreground">สำนักงานใหญ่ (สาขา 00) · โทร. 038-xxxxxx</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      โปรแกรมพิมพ์เอกสาร SSR200 · AS/400 A/R Header Record
                    </p>
                  </div>
                  <div className="text-right">
                    <Badge variant="outline" className="text-xs font-mono font-bold px-2 py-0.5 border-teal-500 text-teal-700">
                      VOUCHER: {printItem.doc_no}
                    </Badge>
                    <p className="text-[11px] text-muted-foreground mt-1 font-mono">
                      วันที่: {fmtDateDMY(printItem.doc_date)}
                    </p>
                  </div>
                </div>

                {/* Customer Details */}
                <div className="grid grid-cols-2 gap-4 p-3 bg-slate-50 dark:bg-slate-800/50 rounded border">
                  <div>
                    <span className="text-[10px] text-muted-foreground block font-semibold">รหัสและชื่อลูกค้า</span>
                    <p className="font-bold text-foreground">
                      <span className="font-mono text-teal-700">{printItem.cust_no}</span> {printItem.cust_name || "—"}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      ประเภทธุรกรรม: <span className="font-medium text-foreground">{getDocTypeInfo(printItem.doc_type).label}</span>
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block font-semibold">แผนก / เอกสารอ้างอิง</span>
                    <p className="font-medium">
                      แผนก: <span className="font-mono">{printItem.dep_code || "01"}</span>
                    </p>
                    {printItem.serial_no && (
                      <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                        หมายเลขเครื่อง/ตัวถัง: {printItem.serial_no}
                      </p>
                    )}
                  </div>
                </div>

                {/* Amount Details */}
                <Table className="text-xs border">
                  <TableHeader className="bg-slate-100 dark:bg-slate-800">
                    <TableRow>
                      <TableHead>รายการ / คำอธิบาย</TableHead>
                      <TableHead className="w-28 text-right">ยอดก่อนภาษี</TableHead>
                      <TableHead className="w-24 text-right">ภาษี (7%)</TableHead>
                      <TableHead className="w-32 text-right">จำนวนเงินสุทธิ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell>
                        <p className="font-semibold">{getDocTypeInfo(printItem.doc_type).shortLabel} — เลขที่ {printItem.doc_no}</p>
                        <p className="text-[10px] text-muted-foreground">
                          วันครบกำหนด: {fmtDateDMY(printItem.due_date)} · สกุลเงิน: {printItem.currency || "BHT"}
                        </p>
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {fmtAmt((printItem.orig_amt || 0) / 1.07)}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {fmtAmt((printItem.orig_amt || 0) - (printItem.orig_amt || 0) / 1.07)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold">
                        {fmtAmt(printItem.orig_amt)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>

                {/* Totals */}
                <div className="flex justify-between items-center p-3 bg-muted/20 rounded border">
                  <div className="text-xs">
                    <span className="text-muted-foreground">ยอดชำระแล้ว: </span>
                    <span className="font-mono font-bold text-emerald-700">{fmtAmt(printItem.paid_amt)} บาท</span>
                  </div>
                  <div className="text-right text-xs">
                    <span className="text-muted-foreground">ยอดคงค้างสุทธิ: </span>
                    <span className="font-mono font-bold text-base text-rose-600">{fmtAmt(printItem.balance)} บาท</span>
                  </div>
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-3 gap-4 pt-6 text-center text-[10px] text-muted-foreground border-t">
                  <div>
                    <div className="border-b border-dashed border-slate-400 pb-8 mb-1"></div>
                    <span>ผู้จัดทำ (Prepared by)</span>
                  </div>
                  <div>
                    <div className="border-b border-dashed border-slate-400 pb-8 mb-1"></div>
                    <span>ผู้ตรวจสอบ (Checked by)</span>
                  </div>
                  <div>
                    <div className="border-b border-dashed border-slate-400 pb-8 mb-1"></div>
                    <span>ผู้มีอำนาจลงนาม (Authorized by)</span>
                  </div>
                </div>
              </div>
            </div>
          )}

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
            <Button
              size="sm"
              className="h-7 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white"
              onClick={() => window.print()}
            >
              <Printer className="mr-1 h-3 w-3" />
              พิมพ์ Voucher (SSR200)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
