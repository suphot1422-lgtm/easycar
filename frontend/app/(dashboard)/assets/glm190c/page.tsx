"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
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
  ChevronLeft,
  ChevronRight,
  Calculator,
  CheckCircle2,
  FileText,
  Calendar,
  Save,
  Plus,
  ArrowRight,
  LogOut,
  Building2,
  User,
  ArrowLeft,
  Tag,
  AlertCircle,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const PAGE_SIZE = 10

interface LookupItem {
  code: string
  name: string
  [key: string]: any
}

export default function GLM190CPage() {
  const router = useRouter()

  // ── Step Navigation (AS/400 Screen Flow) ──
  // Step 1 = SCRN01 & SCRN04 (Select Company, Branch, Document & List View)
  // Step 2 = SCRN02 (Data Entry Screen)
  // Step 3 = SCRN03 (Confirmation / Review Screen)
  const [step, setStep] = useState<1 | 2 | 3>(1)

  // ── Header State (SCRN01) ──
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [docCode] = useState("603") // AS/400 fixed code for GLM190 Maintain Balance Forward

  // ── List & Search State (SCRN04) ──
  const [records, setRecords] = useState<any[]>([])
  const [totalRecords, setTotalRecords] = useState(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)

  // ── Lookups Master Data (SFLDEP, SFLACC, SFLAST, SFLVNO) ──
  const [departments, setDepartments] = useState<LookupItem[]>([])
  const [accounts, setAccounts] = useState<LookupItem[]>([])
  const [vendors, setVendors] = useState<LookupItem[]>([])
  const [assetTypes, setAssetTypes] = useState<any[]>([])
  const [nextDocNo, setNextDocNo] = useState("")

  // ── Lookup Modals Open States (Rule 9: showClose={false}) ──
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false)
  const [deptSearch, setDeptSearch] = useState("")
  const [isAccModalOpen, setIsAccModalOpen] = useState(false)
  const [accSearch, setAccSearch] = useState("")
  const [isTypeModalOpen, setIsTypeModalOpen] = useState(false)
  const [typeSearch, setTypeSearch] = useState("")
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false)
  const [vendorSearch, setVendorSearch] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<"desc1" | "cost" | null>(null)

  // ── Form State (SCRN02 - Data Entry Screen) ──
  const [formData, setFormData] = useState({
    doc_no: "",
    doc_date: "26/09/26",
    status: "A",
    branch: "00",
    dept_code: "03",
    dept_name: "บริหารงานทั่วไป",
    account_code: "2500000",
    account_name: "สินทรัพย์ที่มีตัวตน",
    group_code: "25",
    type_code: "RYAD",
    type_name: "เครื่องใช้สำนักงาน",
    serial_no: 1,
    serial_name: "",
    dep_type: "101", // 100: ไม่คิดค่าเสื่อม, 101: เส้นตรง, 201: อื่นๆ
    vendor_no: "77056",
    vendor_name: "แอดไวซ์ ไอที อินฟินิท บมจ.",
    start_date: "26/09/26",
    years: 5,
    end_date: "26/09/31",
    cost: 0,
    salvage_value: 1.0,
    acc_dep: 0,
    acc_dep_date: "26/09/26",
    desc1: "",
    desc2: "",
    barcode: "",
  })

  const [saving, setSaving] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  // ── Load Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/assets/lookups?company_code=${companyCode}`)
      if (res.ok) {
        const json = await res.json()
        setDepartments(json.departments || [])
        setAccounts(json.accounts || [])
        setVendors(json.vendors || [])
        setAssetTypes(json.asset_types || [])
        setNextDocNo(json.next_doc_no || "")
        return
      }
    } catch {
      // Fallback below
    }

    // Graceful fallback from live endpoints
    try {
      const [depRes, accRes, venRes] = await Promise.all([
        fetch(`/api/v1/codes?cid=DP`),
        fetch(`/api/v1/gl/accounts?company_code=${companyCode}&limit=2000`),
        fetch(`/api/v1/ap/vendors?company_code=${companyCode}&limit=2000`),
      ])
      if (depRes.ok) {
        const dJson = await depRes.json()
        setDepartments((dJson.items || []).map((x: any) => ({ code: x.cno, name: x.name })))
      }
      if (accRes.ok) {
        const aJson = await accRes.json()
        setAccounts((aJson.items || []).map((x: any) => ({
          code: `${x.acc_grp}${x.acc_subgrp}${x.acc_type_code}${x.acc_running || "0000"}`.padEnd(7, "0"),
          name: x.thai_name || "",
        })))
      }
      if (venRes.ok) {
        const vJson = await venRes.json()
        setVendors((vJson.items || []).map((x: any) => ({ code: x.vendor_code, name: x.thai_name || x.eng_name || "" })))
      }
    } catch (e) {
      console.error("Fallback lookup error:", e)
    }
  }, [companyCode])

  // ── Load Records (SCRN04) ──
  const fetchRecords = useCallback(async () => {
    setLoading(true)
    try {
      const grpParam = selectedGroup !== "ALL" ? `&group_code=${selectedGroup}` : ""
      const searchParam = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ""
      const url = `/api/v1/assets/glm190/records?company_code=${companyCode}&page=${page}&limit=${PAGE_SIZE}${grpParam}${searchParam}`
      const res = await fetch(url)
      if (res.ok) {
        const json = await res.json()
        setRecords(json.items || [])
        setTotalRecords(json.total || 0)
        setSelectedRow(0)
        setLoading(false)
        return
      }
    } catch {
      // Fallback below
    }

    // Graceful fallback from /api/v1/assets/items
    try {
      const grpParam = selectedGroup !== "ALL" ? `&group_code=${selectedGroup}` : ""
      const searchParam = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ""
      const url = `/api/v1/assets/items?company_code=${companyCode}&limit=1000${grpParam}${searchParam}`
      const res = await fetch(url)
      if (res.ok) {
        const json = await res.json()
        const allItems = json.items || []
        setTotalRecords(allItems.length)
        const start = (page - 1) * PAGE_SIZE
        setRecords(allItems.slice(start, start + PAGE_SIZE))
        setSelectedRow(0)
      } else {
        setRecords([])
        setTotalRecords(0)
      }
    } catch (err) {
      console.error("Error fetching GLM190 records:", err)
      setRecords([])
      setTotalRecords(0)
    } finally {
      setLoading(false)
    }
  }, [companyCode, selectedGroup, search, page])

  useEffect(() => {
    fetchLookups()
  }, [fetchLookups])

  useEffect(() => {
    fetchRecords()
  }, [fetchRecords])

  // ── Global Keyboard Shortcuts (F3, F6, F12) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (step > 1) {
          setStep(1)
        } else {
          router.push("/assets")
        }
      } else if (e.key === "F6" && step === 1) {
        e.preventDefault()
        handleNewEntry()
      } else if (e.key === "F12") {
        e.preventDefault()
        if (step === 3) setStep(2)
        else if (step === 2) setStep(1)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [step, router])

  // ── Auto Calculate End Date from Start Date + Years ──
  const calculateEndDate = (startDateStr: string, numYears: number): string => {
    const parts = (startDateStr || "").split("/")
    if (parts.length === 3) {
      const dd = parts[0]
      const mm = parts[1]
      const yy = parseInt(parts[2], 10)
      if (!isNaN(yy)) {
        const endYy = (yy + numYears) % 100
        return `${dd}/${mm}/${endYy.toString().padStart(2, "0")}`
      }
    }
    return startDateStr
  }

  // ── Auto Generate Barcode per AS/400 (lines 944-955) ──
  const generateBarcode = (grp: string, typ: string, dept: string, ser: number, dateStr: string) => {
    const parts = (dateStr || "").split("/")
    const mm = parts[1] || "09"
    const yy = parts[2] || "26"
    const btyp = ((grp || "25").slice(0, 2) + (typ || "RY").slice(0, 2)).padEnd(4, " ").slice(0, 4)
    const bdep = (dept || "03").padStart(2, "0").slice(0, 2)
    const bmat = (typ || "RYAD").length >= 4 ? (typ || "RYAD").slice(2, 4) : "AA"
    const bser = String(ser || 1).padStart(4, "0")
    return `${btyp}${bdep}${bmat}-${bser}-${mm}${yy}`
  }

  const handleStartDateChange = (val: string) => {
    setFormData((prev) => {
      const newEnd = calculateEndDate(val, prev.years)
      const newBarcode = generateBarcode(prev.group_code, prev.type_code, prev.dept_code, prev.serial_no, val)
      return {
        ...prev,
        start_date: val,
        end_date: newEnd,
        acc_dep_date: prev.acc_dep_date || val,
        barcode: newBarcode,
      }
    })
  }

  const handleYearsChange = (numYears: number) => {
    setFormData((prev) => ({
      ...prev,
      years: numYears,
      end_date: calculateEndDate(prev.start_date, numYears),
    }))
  }

  // ── Start New Entry (F6 / *Blanks For New) ──
  const handleNewEntry = () => {
    const now = new Date()
    const dd = String(now.getDate()).padStart(2, "0")
    const mm = String(now.getMonth() + 1).padStart(2, "0")
    const yy = String(now.getFullYear()).slice(-2)
    const today = `${dd}/${mm}/${yy}`

    const autoDoc = nextDocNo || `66${mm}${dd}`
    const defaultGroup = "25"
    const matchingTypes = assetTypes.filter((t) => t.group_code === defaultGroup)
    const firstType = matchingTypes[0] || { type_code: "RYAD", name: "เครื่องใช้สำนักงาน", next_serial: 1 }
    const serNum = Number(firstType.next_serial || 0) + 1
    const barcode = generateBarcode(defaultGroup, firstType.type_code, departments[0]?.code || "03", serNum, today)

    setFormData({
      doc_no: autoDoc,
      doc_date: today,
      status: "A",
      branch: branchCode,
      dept_code: departments[0]?.code || "03",
      dept_name: departments[0]?.name || "บริหารงานทั่วไป",
      account_code: accounts[0]?.code || "2500000",
      account_name: accounts[0]?.name || "สินทรัพย์ที่มีตัวตน",
      group_code: defaultGroup,
      type_code: firstType.type_code,
      type_name: firstType.name,
      serial_no: serNum,
      serial_name: "",
      dep_type: "101",
      vendor_no: vendors[0]?.code || "",
      vendor_name: vendors[0]?.name || "",
      start_date: today,
      years: 5,
      end_date: calculateEndDate(today, 5),
      cost: 0,
      salvage_value: 1.0,
      acc_dep: 0,
      acc_dep_date: today,
      desc1: "",
      desc2: "",
      barcode: barcode,
    })

    setStep(2)
  }

  // ── Select Existing Item to Edit (Double-click Row) ──
  const handleSelectRecord = (item: any) => {
    const parts = (item.asset_code || "").split("-")
    const grp = parts[0] || item.group_code || "25"
    const typ = parts[1] || item.type_code || "RYAD"
    const ser = parseInt(parts[2] || item.serial_no || "1", 10)

    setFormData({
      doc_no: item.doc_no || "660001",
      doc_date: item.doc_date || "26/09/26",
      status: item.status || "A",
      branch: item.branch_code || "00",
      dept_code: item.dept_code || "03",
      dept_name: item.dept_name || "",
      account_code: "2500000",
      account_name: "สินทรัพย์ที่มีตัวตน",
      group_code: grp,
      type_code: typ,
      type_name: item.group_name || "",
      serial_no: ser,
      serial_name: item.asset_name || "",
      dep_type: item.dep_type || "101",
      vendor_no: item.vendor_no || "",
      vendor_name: item.vendor_name || "",
      start_date: item.start_date || "26/09/26",
      years: item.years || 5,
      end_date: item.end_date || "26/09/31",
      cost: item.cost || 0,
      salvage_value: item.salvage_value || 1.0,
      acc_dep: item.prior_dep || item.acc_dep || 0,
      acc_dep_date: item.start_date || "26/09/26",
      desc1: item.desc1 || item.asset_name || "",
      desc2: item.desc2 || "",
      barcode: item.barcode || generateBarcode(grp, typ, item.dept_code || "03", ser, item.start_date || "26/09/26"),
    })

    setStep(2)
  }

  // ── Proceed from Step 2 to Step 3 (Review Confirmation) ──
  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setErrorField(null)
    if (!formData.desc1.trim()) {
      setErrorField("desc1")
      setFormError("กรุณากรอกชื่อ/รายละเอียดทรัพย์สิน บรรทัดที่ 1")
      return
    }
    if (formData.cost <= 0) {
      setErrorField("cost")
      setFormError("กรุณากรอกราคาทุนทรัพย์สินให้มากกว่า 0 บาท")
      return
    }
    setStep(3)
  }

  // ── Save to BIKAS1 and BIKAS2 ──
  const handleSave = async () => {
    setFormError(null)
    setSaving(true)
    try {
      const res = await fetch("/api/v1/assets/glm190/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          doc_no: formData.doc_no,
          doc_date: formData.doc_date,
          status: formData.status,
          branch: formData.branch,
          dept_code: formData.dept_code,
          account_code: formData.account_code,
          group_code: formData.group_code,
          type_code: formData.type_code,
          serial_no: formData.serial_no,
          serial_name: formData.serial_name || formData.desc1,
          dep_type: formData.dep_type,
          vendor_no: formData.vendor_no,
          start_date: formData.start_date,
          years: formData.years,
          end_date: formData.end_date,
          cost: formData.cost,
          salvage_value: formData.salvage_value,
          acc_dep: formData.acc_dep,
          acc_dep_date: formData.acc_dep_date,
          desc1: formData.desc1,
          desc2: formData.desc2,
        }),
      })

      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || `HTTP ${res.status}`)
      }

      const json = await res.json()
      setToastMsg(`บันทึกเรียบร้อย: ${json.asset_code} (เลขที่เอกสาร ${json.doc_no})`)
      setTimeout(() => setToastMsg(null), 4000)

      setStep(1)
      fetchRecords()
      fetchLookups()
    } catch (err: any) {
      setFormError(`เกิดข้อผิดพลาดในการบันทึก: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // ── Net Book Value Live Calculation ──
  const netBookValue = Math.max(0, formData.cost - formData.acc_dep)
  const fullAssetCode = `${formData.group_code}-${formData.type_code}-${String(formData.serial_no).padStart(4, "0")}`

  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE))

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-7xl mx-auto pb-24 text-slate-800 dark:text-slate-200">
      {/* ── Page Header Banner (Rule 10: No Back Arrow at top-left) ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
              บันทึก ยอดค่าเสื่อมสะสมคงค้างของระบบทรัพย์สิน
            </h1>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            บันทึกและปรับปรุงทะเบียนทรัพย์สินและยอดค่าเสื่อมราคาสะสมยกมา
          </p>
        </div>

        {/* ── Workflow Step Indicator ── */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={cn(
              "px-3 py-1 rounded font-medium transition-colors",
              step === 1
                ? "bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs font-bold"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            1. เลือกเอกสาร
          </button>
          <span className="text-slate-300 dark:text-slate-600">/</span>
          <button
            type="button"
            onClick={() => {
              if (formData.desc1) setStep(2)
            }}
            className={cn(
              "px-3 py-1 rounded font-medium transition-colors",
              step === 2
                ? "bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs font-bold"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            2. ป้อนข้อมูลทรัพย์สิน
          </button>
          <span className="text-slate-300 dark:text-slate-600">/</span>
          <button
            type="button"
            onClick={() => {
              if (formData.desc1 && formData.cost > 0) setStep(3)
            }}
            className={cn(
              "px-3 py-1 rounded font-medium transition-colors",
              step === 3
                ? "bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs font-bold"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            3. ยืนยันข้อมูล
          </button>
        </div>
      </div>

      {/* ── Toast Message ── */}
      {toastMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-2.5 rounded-lg flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span className="font-semibold">{toastMsg}</span>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 1: SCRN01 & SCRN04 - Header Selector & Document Selection Table
      ══════════════════════════════════════════════════════════════════════ */}
      {step === 1 && (
        <div className="space-y-4">
          {/* SCRN01: Company & Branch Header Bar (Rule 5: No Isolated Numbers) */}
          <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 rounded-lg flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">บริษัท:</span>
                <span className="font-bold text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 rounded border border-rose-200 dark:border-rose-900">
                  99 — บ.ระยองอีซูซุเซลส์ จก.
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">สาขา:</span>
                <select
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  className="h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-white focus:ring-1 focus:ring-rose-500"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขาเมืองระยอง</option>
                  <option value="02">02 — สาขาแกลง</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-500">รหัสเอกสาร:</span>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {docCode} (ยอดยกมา)
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={handleNewEntry}
                className="h-8 px-3 text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white shadow-xs"
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                บันทึกรายการใหม่ (F6)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchRecords}
                disabled={loading}
                className="h-8 px-2.5 text-xs border-slate-300 dark:border-slate-700"
              >
                <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-500", loading && "animate-spin")} />
                รีเฟรช
              </Button>
            </div>
          </div>

          {/* Filter Chips by Asset Group */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-medium mr-1">หมวดทรัพย์สิน:</span>
            {[
              { id: "ALL", label: "ทั้งหมด" },
              { id: "21", label: "21 สิ่งปลูกสร้างและอาคาร" },
              { id: "22", label: "22 สิ่งก่อสร้าง" },
              { id: "23", label: "23 เครื่องมือและเครื่องจักร" },
              { id: "24", label: "24 ยานพาหนะ (รถยนต์)" },
              { id: "25", label: "25 เครื่องตกแต่งและติดตั้ง" },
              { id: "26", label: "26 ที่ดิน" },
              { id: "32", label: "32 ลิขสิทธิ์คอมพิวเตอร์" },
            ].map((grp) => (
              <button
                key={grp.id}
                type="button"
                onClick={() => {
                  setSelectedGroup(grp.id)
                  setPage(1)
                }}
                className={cn(
                  "px-2.5 py-1 rounded-full border text-[11px] transition-colors",
                  selectedGroup === grp.id
                    ? "bg-rose-700 border-rose-700 text-white font-semibold"
                    : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-rose-400"
                )}
              >
                {grp.label}
              </button>
            ))}
          </div>

          {/* Search Bar (Rule 5: No dummy placeholder text) */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="h-8.5 pl-8.5 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
              aria-label="ค้นหาข้อมูลทรัพย์สิน"
            />
          </div>

          {/* Subfile Hint Caption (Rule 11) */}
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>(ดับเบิลคลิกที่แถวเพื่อดูหรือแก้ไขแบบฟอร์มบันทึกข้อมูล หรือกด F6 เพื่อสร้างรายการใหม่)</span>
          </div>

          {/* SCRN04: Documents / Assets Table (Rule 11: No Actions column with edit/delete icons) */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900 shadow-xs">
            <Table>
              <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80">
                <TableRow className="h-8 text-[11px] border-b border-slate-200 dark:border-slate-700 font-bold">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="w-28">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24">วันที่เอกสาร</TableHead>
                  <TableHead className="w-32">รหัสทรัพย์สิน</TableHead>
                  <TableHead className="min-w-[200px]">ชื่อทรัพย์สิน / รายการ</TableHead>
                  <TableHead className="w-32">หมวดทรัพย์สิน</TableHead>
                  <TableHead className="w-24">แผนก</TableHead>
                  <TableHead className="w-28 text-right">ราคาทุน (บาท)</TableHead>
                  <TableHead className="w-28 text-right">ค่าเสื่อมสะสม</TableHead>
                  <TableHead className="w-28 text-right">มูลค่าคงเหลือ</TableHead>
                  <TableHead className="w-20 text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-32 text-center text-xs text-slate-500">
                      กำลังดึงข้อมูลทะเบียนยอดยกมา...
                    </TableCell>
                  </TableRow>
                ) : records.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-32 text-center text-xs text-slate-500">
                      ไม่พบข้อมูลรายการทรัพย์สินที่ตรงตามเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  records.map((item, idx) => {
                    const rowNum = (page - 1) * PAGE_SIZE + idx + 1
                    return (
                      <TableRow
                        key={idx}
                        className={cn(
                          "h-8 text-xs border-b border-slate-100 dark:border-slate-800 cursor-pointer transition-colors",
                          selectedRow === idx
                            ? "bg-rose-50/70 dark:bg-rose-950/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        )}
                        onClick={() => setSelectedRow(idx)}
                        onDoubleClick={() => handleSelectRecord(item)}
                        title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล"
                      >
                        <TableCell className="text-center text-slate-400 py-1 font-mono text-[10px]">
                          {rowNum}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-red-700 dark:text-red-400 py-1">
                          {item.doc_no || "-"}
                        </TableCell>
                        <TableCell className="font-mono text-[11px] text-slate-600 dark:text-slate-400 py-1">
                          {item.doc_date}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-slate-900 dark:text-slate-100 py-1">
                          {item.asset_code}
                        </TableCell>
                        <TableCell className="py-1 truncate max-w-[220px]">
                          {item.asset_name || item.desc1}
                        </TableCell>
                        <TableCell className="py-1 text-slate-600 dark:text-slate-400 text-[11px]">
                          {item.group_name}
                        </TableCell>
                        <TableCell className="py-1 text-slate-600 dark:text-slate-400 text-[11px]">
                          {item.dept_name}
                        </TableCell>
                        <TableCell className="py-1 text-right font-mono">
                          ฿{formatCurrency(item.cost)}
                        </TableCell>
                        <TableCell className="py-1 text-right font-mono text-rose-600 dark:text-rose-400 font-semibold">
                          ฿{formatCurrency(item.acc_dep)}
                        </TableCell>
                        <TableCell className="py-1 text-right font-mono font-bold text-slate-900 dark:text-white">
                          ฿{formatCurrency(item.net_book_value)}
                        </TableCell>
                        <TableCell className="py-1 text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] px-1.5 py-0 font-mono",
                              item.status === "A" && "bg-emerald-50 text-emerald-700 border-emerald-300"
                            )}
                          >
                            {item.status === "A" ? "ใช้งานปกติ" : item.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Strict Pagination (Rule 7: PAGE_SIZE = 10) */}
          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span>
              แสดง {records.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} -{" "}
              {Math.min(page * PAGE_SIZE, totalRecords)} จากทั้งหมด {totalRecords.toLocaleString()} รายการ
            </span>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="h-7 px-2 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-0.5" />
                ก่อนหน้า
              </Button>
              <span className="font-mono text-xs px-2 font-semibold">
                หน้า {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-7 px-2 text-xs"
              >
                ถัดไป
                <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 2: SCRN02 - Data Entry Screen (AS/400 Form Layout)
      ══════════════════════════════════════════════════════════════════════ */}
      {step === 2 && (
        <form onSubmit={handleProceedToReview} className="space-y-4">
          {/* Card Header Info */}
          <div className="bg-slate-900 text-white p-3.5 rounded-lg flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded bg-rose-600/40 text-rose-300 font-mono font-bold flex items-center justify-center text-sm border border-rose-500/50">
                02
              </div>
              <div>
                <h2 className="text-sm font-bold tracking-wide">
                  ป้อนรายละเอียดทะเบียนทรัพย์สินถาวร
                </h2>
                <p className="text-[11px] text-slate-400">
                  รหัสเอกสาร: 603 (ยอดยกมา) | รหัสทรัพย์สินเต็ม:{" "}
                  <span className="font-mono text-rose-300 font-bold">{fullAssetCode}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep(1)}
                className="h-7.5 px-3 text-xs bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
              >
                <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                กลับหน้ารายการ (F12)
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-7.5 px-3 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                ตรวจสอบข้อมูล (Enter)
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
          </div>

          {/* Form Grid Sections */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Section 1: ข้อมูลหัวเอกสารและองค์กร */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-rose-500" />
                  1. ข้อมูลหัวเอกสารและหน่วยงาน
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                {/* Company Code (CMPCD# - Locked Red) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    บริษัท
                  </label>
                  <Input
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    disabled
                    className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                {/* Branch Code (BRNCD# - Locked Red) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    สาขา
                  </label>
                  <Input
                    value="00 — สำนักงานใหญ่"
                    disabled
                    className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                {/* Document No. (DOCNO#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    เลขที่เอกสาร
                  </label>
                  <Input
                    value={formData.doc_no}
                    onChange={(e) => setFormData({ ...formData, doc_no: e.target.value })}
                    className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800"
                    maxLength={15}
                  />
                </div>

                {/* Document Date (DOCDT#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    วันที่เอกสาร
                  </label>
                  <AS400DatePicker
                    value={formData.doc_date}
                    onChange={(d) => setFormData({ ...formData, doc_date: d })}
                  />
                </div>

                {/* Status Toggle (RCD# - Rule 5) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    สถานะระเบียน (A/I)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, status: "A" })}
                      className={cn(
                        "h-8 px-3 rounded text-xs font-semibold border transition-colors",
                        formData.status === "A"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-slate-100 text-slate-600 border-slate-300"
                      )}
                    >
                      A — ใช้งานปกติ
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, status: "I" })}
                      className={cn(
                        "h-8 px-3 rounded text-xs font-semibold border transition-colors",
                        formData.status === "I"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-slate-100 text-slate-600 border-slate-300"
                      )}
                    >
                      I — ยกเลิก
                    </button>
                  </div>
                </div>

                {/* Department (DEP# with F4 Lookup) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    แผนกรับผิดชอบ
                  </label>
                  <div className="flex gap-1.5">
                    <Input
                      value={`${formData.dept_code} — ${formData.dept_name}`}
                      readOnly
                      className="h-8 text-xs bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsDeptModalOpen(true)}
                      className="h-8 px-2 text-xs border-slate-300 dark:border-slate-700"
                      title="กด F4 หรือคลิกเพื่อค้นหาแผนก"
                    >
                      <Search className="h-3.5 w-3.5 text-slate-500" />
                      F4
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: ผูกผังบัญชีและข้อมูลรหัสทรัพย์สิน */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Calculator className="h-3.5 w-3.5 text-rose-500" />
                  2. ผูกผังบัญชีและรหัสทรัพย์สิน
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                {/* Account Code (ACC# with F4 Lookup) */}
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ผังบัญชีแยกประเภททรัพย์สิน
                  </label>
                  <div className="flex gap-1.5">
                    <Input
                      value={`${formData.account_code} — ${formData.account_name}`}
                      readOnly
                      className="h-8 text-xs bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsAccModalOpen(true)}
                      className="h-8 px-2 text-xs border-slate-300 dark:border-slate-700"
                      title="กด F4 หรือคลิกเพื่อค้นหาผังบัญชี"
                    >
                      <Search className="h-3.5 w-3.5 text-slate-500" />
                      F4
                    </Button>
                  </div>
                </div>

                {/* Group Code (AST#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    หมวดทรัพย์สิน
                  </label>
                  <select
                    value={formData.group_code}
                    onChange={(e) => {
                      const newGrp = e.target.value
                      const matching = assetTypes.filter((t) => t.group_code === newGrp)
                      const first = matching[0] || { type_code: "RYAA", name: "", next_serial: 1 }
                      const newSer = Number(first.next_serial || 0) + 1
                      const newBarcode = generateBarcode(newGrp, first.type_code, formData.dept_code, newSer, formData.start_date)
                      setFormData((prev) => ({
                        ...prev,
                        group_code: newGrp,
                        type_code: first.type_code,
                        type_name: first.name,
                        serial_no: newSer,
                        barcode: newBarcode,
                      }))
                    }}
                    className="h-8 w-full px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                  >
                    <option value="21">21 — สิ่งปลูกสร้างและอาคาร</option>
                    <option value="22">22 — สิ่งก่อสร้าง</option>
                    <option value="23">23 — เครื่องมือและเครื่องจักร</option>
                    <option value="24">24 — ยานพาหนะ (รถยนต์)</option>
                    <option value="25">25 — เครื่องตกแต่งและติดตั้ง</option>
                    <option value="26">26 — ที่ดิน</option>
                    <option value="32">32 — ลิขสิทธิ์คอมพิวเตอร์</option>
                  </select>
                </div>

                {/* Sub-type Code (AST1# with F4 Lookup) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    รหัสประเภทย่อย
                  </label>
                  <div className="flex gap-1.5">
                    <Input
                      value={`${formData.type_code} — ${formData.type_name}`}
                      readOnly
                      className="h-8 text-xs bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsTypeModalOpen(true)}
                      className="h-8 px-2 text-xs border-slate-300 dark:border-slate-700"
                      title="กด F4 หรือคลิกเพื่อค้นหารหัสประเภทย่อย"
                    >
                      <Search className="h-3.5 w-3.5 text-slate-500" />
                      F4
                    </Button>
                  </div>
                </div>

                {/* Serial No. (SER# - Numeric with onFocus select) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ลำดับทรัพย์สิน
                  </label>
                  <Input
                    type="number"
                    value={formData.serial_no}
                    onChange={(e) => {
                      const newSer = Math.max(1, parseInt(e.target.value) || 1)
                      const newBarcode = generateBarcode(formData.group_code, formData.type_code, formData.dept_code, newSer, formData.start_date)
                      setFormData({ ...formData, serial_no: newSer, barcode: newBarcode })
                    }}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono font-bold"
                    min={1}
                    max={9999}
                  />
                </div>

                {/* Depreciation Type (TYP#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ประเภทการคิดค่าเสื่อมราคา
                  </label>
                  <select
                    value={formData.dep_type}
                    onChange={(e) => setFormData({ ...formData, dep_type: e.target.value })}
                    className="h-8 w-full px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                  >
                    <option value="101">101 — วิธีเส้นตรงตามอายุการใช้งาน</option>
                    <option value="100">100 — ไม่คิดค่าเสื่อมราคา (ที่ดิน)</option>
                    <option value="201">201 — อัตราพิเศษ / อื่นๆ</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section 3: แหล่งที่มาและผู้ขาย */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-rose-500" />
                  3. ข้อมูลผู้ขายและจัดซื้อ
                </span>
              </div>

              <div className="text-xs">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  รหัสผู้ขาย / เจ้าหนี้
                </label>
                <div className="flex gap-1.5">
                  <Input
                    value={`${formData.vendor_no} — ${formData.vendor_name}`}
                    readOnly
                    className="h-8 text-xs bg-slate-50 dark:bg-slate-800 font-medium"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsVendorModalOpen(true)}
                    className="h-8 px-2 text-xs border-slate-300 dark:border-slate-700"
                    title="กด F4 หรือคลิกเพื่อค้นหาผู้ขาย"
                  >
                    <Search className="h-3.5 w-3.5 text-slate-500" />
                    F4
                  </Button>
                </div>
              </div>
            </div>

            {/* Section 4: ตารางและมูลค่าค่าเสื่อมราคา */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-rose-500" />
                  4. ตารางและมูลค่าค่าเสื่อมราคา (Depreciation Schedule)
                </span>
                <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  NBV = ฿{formatCurrency(netBookValue)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                {/* Received Date (SDTE#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    วันที่รับทรัพย์สิน
                  </label>
                  <AS400DatePicker
                    value={formData.start_date}
                    onChange={handleStartDateChange}
                  />
                </div>

                {/* Years (YEAR#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    จำนวนปีที่คิดค่าเสื่อม
                  </label>
                  <Input
                    type="number"
                    value={formData.years}
                    onChange={(e) => handleYearsChange(Math.max(1, parseInt(e.target.value) || 1))}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono font-bold"
                    min={1}
                    max={50}
                  />
                </div>

                {/* End Date (EDTE# - Auto-calculated locked red) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    วันสิ้นสุดการคิดค่าเสื่อม
                  </label>
                  <Input
                    value={formData.end_date}
                    disabled
                    className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                {/* Depreciate End Date (ACDT#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    วันสิ้นสุดค่าเสื่อมสะสมยกมา
                  </label>
                  <AS400DatePicker
                    value={formData.acc_dep_date}
                    onChange={(d) => setFormData({ ...formData, acc_dep_date: d })}
                  />
                </div>

                {/* Cost Amount (AMT#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ราคาทุนทรัพย์สิน (บาท) *
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.cost}
                    onChange={(e) => {
                      setFormData({ ...formData, cost: parseFloat(e.target.value) || 0 })
                      if (errorField === "cost") {
                        setErrorField(null)
                        setFormError(null)
                      }
                    }}
                    onFocus={(e) => e.target.select()}
                    className={cn(
                      "h-8 text-xs font-mono font-bold text-right",
                      errorField === "cost" && "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                    )}
                  />
                </div>

                {/* Salvage Value (SVL#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ราคาซาก (Salvage Value)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.salvage_value}
                    onChange={(e) => setFormData({ ...formData, salvage_value: parseFloat(e.target.value) || 0 })}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono text-right"
                  />
                </div>

                {/* Acc. Depreciation Forward (ACDP#) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ค่าเสื่อมสะสมคงค้างยกมา
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.acc_dep}
                    onChange={(e) => setFormData({ ...formData, acc_dep: parseFloat(e.target.value) || 0 })}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono font-bold text-right text-rose-600 dark:text-rose-400"
                  />
                </div>

                {/* Net Book Value (Calculated Live) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    มูลค่าสุทธิตามบัญชียกมา (NBV)
                  </label>
                  <Input
                    value={`฿${formatCurrency(netBookValue)}`}
                    disabled
                    className="h-8 text-xs font-mono font-bold text-right text-emerald-700 dark:text-emerald-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>
            </div>

            {/* Section 5: รายละเอียดและคำบรรยาย (Product Descriptions - Rule 5: No placeholders) */}
            <div className="col-span-1 md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-rose-500" />
                  5. รายละเอียดและคำบรรยายทรัพย์สิน
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  รหัสบาร์โค้ด: <span className="text-red-700 dark:text-red-400 font-bold">{formData.barcode}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ชื่อ/รายละเอียดทรัพย์สิน บรรทัดที่ 1 *
                  </label>
                  <Input
                    value={formData.desc1}
                    onChange={(e) => {
                      setFormData({ ...formData, desc1: e.target.value })
                      if (errorField === "desc1") {
                        setErrorField(null)
                        setFormError(null)
                      }
                    }}
                    maxLength={50}
                    className={cn(
                      "h-8 text-xs font-medium",
                      errorField === "desc1" && "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                    )}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    รายละเอียดเพิ่มเติม บรรทัดที่ 2
                  </label>
                  <Input
                    value={formData.desc2}
                    onChange={(e) => setFormData({ ...formData, desc2: e.target.value })}
                    maxLength={50}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              {formError && (
                <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>
          </div>

          {/* Form Actions Footer */}
          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStep(1)}
              className="h-8 px-4 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1" />
              กลับ (F12)
            </Button>

            <Button
              type="submit"
              size="sm"
              className="h-8 px-4 text-xs bg-rose-700 hover:bg-rose-800 text-white font-semibold"
            >
              ตรวจสอบและไปขั้นตอนต่อไป (Enter)
              <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </form>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 3: SCRN03 - Confirmation Screen (AS/400 Review Layout)
      ══════════════════════════════════════════════════════════════════════ */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="bg-slate-900 text-white p-4 rounded-lg flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded bg-emerald-600/40 text-emerald-300 font-mono font-bold flex items-center justify-center text-sm border border-emerald-500/50">
                03
              </div>
              <div>
                <h2 className="text-sm font-bold tracking-wide">
                  ตรวจสอบและยืนยันการบันทึกข้อมูล
                </h2>
                <p className="text-[11px] text-slate-400">
                  กรุณาตรวจสอบความถูกต้องของข้อมูลก่อนยืนยันบันทึกลงในระบบทะเบียนทรัพย์สิน
                </p>
              </div>
            </div>
          </div>

          {/* Confirmation Voucher Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-6 shadow-sm">
            {/* Header Voucher */}
            <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-wrap justify-between items-start gap-4">
              <div>
                <span className="text-[11px] text-slate-500 tracking-wider font-semibold">
                  ใบสำคัญทะเบียนทรัพย์สินถาวร
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  99 — บ.ระยองอีซูซุเซลส์ จก. (สาขา 00 — สำนักงานใหญ่)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  แผนก: <span className="font-semibold text-slate-800 dark:text-slate-200">{formData.dept_code} — {formData.dept_name}</span> | วันที่เอกสาร: <span className="font-mono font-semibold">{formData.doc_date}</span>
                </p>
              </div>

              <div className="text-right">
                <span className="text-[11px] text-slate-500 block">เลขที่เอกสาร / รหัสทรัพย์สิน</span>
                <span className="text-base font-mono font-bold text-red-700 dark:text-red-400">
                  {formData.doc_no}
                </span>
                <div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                  {fullAssetCode}
                </div>
              </div>
            </div>

            {/* Asset Identity Box */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-lg text-xs">
              <div>
                <span className="text-slate-500 block text-[11px]">ชื่อทรัพย์สิน / รายการ</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white block mt-0.5">
                  {formData.desc1}
                </span>
                {formData.desc2 && (
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    {formData.desc2}
                  </span>
                )}
              </div>

              <div>
                <span className="text-slate-500 block text-[11px]">ผังบัญชีแยกประเภท</span>
                <span className="font-semibold text-slate-900 dark:text-white block mt-0.5">
                  {formData.account_code} — {formData.account_name}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  ผู้ขาย: {formData.vendor_no} — {formData.vendor_name || "ไม่ระบุ"}
                </span>
              </div>
            </div>

            {/* Financial Summary 4-Column Metric */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50/40 dark:bg-slate-900/40">
              <div>
                <span className="text-[11px] text-slate-500 font-medium">ราคาทุนทรัพย์สิน (Cost)</span>
                <div className="text-base font-mono font-bold text-slate-900 dark:text-white mt-1">
                  ฿{formatCurrency(formData.cost)}
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-500 font-medium">ค่าเสื่อมสะสมยกมา (Acc. Dep)</span>
                <div className="text-base font-mono font-bold text-rose-600 dark:text-rose-400 mt-1">
                  ฿{formatCurrency(formData.acc_dep)}
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-500 font-medium">มูลค่าคงเหลือสุทธิ (NBV)</span>
                <div className="text-base font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  ฿{formatCurrency(netBookValue)}
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-500 font-medium">ราคาซาก (Salvage)</span>
                <div className="text-base font-mono font-bold text-slate-600 dark:text-slate-300 mt-1">
                  ฿{formatCurrency(formData.salvage_value)}
                </div>
              </div>
            </div>

            {/* Depreciation Schedule Details */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
              <div>
                <span className="block text-[10px] text-slate-400 uppercase">วันที่เริ่มคิดค่าเสื่อม</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{formData.start_date}</span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 uppercase">อายุการใช้งาน</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{formData.years} ปี</span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 uppercase">วันสิ้นสุดการคิดค่าเสื่อม</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{formData.end_date}</span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 uppercase">บาร์โค้ดทรัพย์สิน</span>
                <span className="font-mono font-semibold text-red-700 dark:text-red-400">{formData.barcode}</span>
              </div>
            </div>
          </div>

          {formError && (
            <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Action Confirmation Buttons */}
          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStep(2)}
              disabled={saving}
              className="h-8 px-4 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1" />
              กลับไปแก้ไขข้อมูล (F12)
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={saving}
              className="h-8 px-5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs"
            >
              <Save className="h-3.5 w-3.5 mr-1.5" />
              {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกข้อมูลเข้าแฟ้มหลัก (Enter)"}
            </Button>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          PROMPT F4 LOOKUP MODALS (SFLDEP, SFLACC, SFLAST, SFLVNO)
          Rule 9: showClose={false}, Fixed Header & Footer, Internal Scroll
      ══════════════════════════════════════════════════════════════════════ */}

      {/* 1. SFLDEP: Department Lookup Modal */}
      <Dialog open={isDeptModalOpen} onOpenChange={setIsDeptModalOpen}>
        <DialogContent showClose={false} className="max-w-lg bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
          <DialogHeader className="bg-slate-900 text-white p-3 px-4 flex flex-row items-center justify-between shrink-0">
            <DialogTitle className="text-xs font-bold text-white tracking-wide">
              ค้นหาแผนกรับผิดชอบ (F4)
            </DialogTitle>
          </DialogHeader>
          <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={deptSearch}
              onChange={(e) => setDeptSearch(e.target.value)}
              aria-label="ค้นหารหัสหรือชื่อแผนก"
              className="h-8 text-xs shrink-0"
              autoFocus
            />
            <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded divide-y divide-slate-100 dark:divide-slate-800 max-h-64">
              {departments
                .filter(
                  (d) =>
                    d.code.toLowerCase().includes(deptSearch.toLowerCase()) ||
                    d.name.toLowerCase().includes(deptSearch.toLowerCase())
                )
                .map((d) => (
                  <div
                    key={d.code}
                    onClick={() => {
                      setFormData({ ...formData, dept_code: d.code, dept_name: d.name })
                      setIsDeptModalOpen(false)
                    }}
                    className="p-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer flex items-center justify-between text-xs"
                  >
                    <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{d.code}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">{d.name}</span>
                  </div>
                ))}
            </div>
          </div>
          <DialogFooter className="p-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsDeptModalOpen(false)}
              className="h-7.5 px-3 text-xs"
            >
              ปิดหน้าต่าง (F12)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 2. SFLACC: Account Code Lookup Modal */}
      <Dialog open={isAccModalOpen} onOpenChange={setIsAccModalOpen}>
        <DialogContent showClose={false} className="max-w-lg bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
          <DialogHeader className="bg-slate-900 text-white p-3 px-4 flex flex-row items-center justify-between shrink-0">
            <DialogTitle className="text-xs font-bold text-white tracking-wide">
              ค้นหาผังบัญชีแยกประเภท (F4)
            </DialogTitle>
          </DialogHeader>
          <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={accSearch}
              onChange={(e) => setAccSearch(e.target.value)}
              aria-label="ค้นหารหัสบัญชีหรือชื่อบัญชี"
              className="h-8 text-xs shrink-0"
              autoFocus
            />
            <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded divide-y divide-slate-100 dark:divide-slate-800 max-h-64">
              {accounts
                .filter(
                  (a) =>
                    a.code.toLowerCase().includes(accSearch.toLowerCase()) ||
                    a.name.toLowerCase().includes(accSearch.toLowerCase())
                )
                .map((a) => (
                  <div
                    key={a.code}
                    onClick={() => {
                      setFormData({ ...formData, account_code: a.code, account_name: a.name })
                      setIsAccModalOpen(false)
                    }}
                    className="p-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer flex items-center justify-between text-xs"
                  >
                    <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{a.code}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[320px]">
                      {a.name}
                    </span>
                  </div>
                ))}
            </div>
          </div>
          <DialogFooter className="p-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAccModalOpen(false)}
              className="h-7.5 px-3 text-xs"
            >
              ปิดหน้าต่าง (F12)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 3. SFLAST: Asset Sub-type Lookup Modal */}
      <Dialog open={isTypeModalOpen} onOpenChange={setIsTypeModalOpen}>
        <DialogContent showClose={false} className="max-w-lg bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
          <DialogHeader className="bg-slate-900 text-white p-3 px-4 flex flex-row items-center justify-between shrink-0">
            <DialogTitle className="text-xs font-bold text-white tracking-wide">
              ค้นหารหัสประเภทย่อยทรัพย์สิน (F4)
            </DialogTitle>
          </DialogHeader>
          <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={typeSearch}
              onChange={(e) => setTypeSearch(e.target.value)}
              aria-label="ค้นหารหัสหรือชื่อประเภทย่อย"
              className="h-8 text-xs shrink-0"
              autoFocus
            />
            <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded divide-y divide-slate-100 dark:divide-slate-800 max-h-64">
              {assetTypes
                .filter((t) => t.group_code === formData.group_code)
                .filter(
                  (t) =>
                    t.type_code.toLowerCase().includes(typeSearch.toLowerCase()) ||
                    t.name.toLowerCase().includes(typeSearch.toLowerCase())
                )
                .map((t) => (
                  <div
                    key={t.type_code}
                    onClick={() => {
                      const newSer = Number(t.next_serial || 0) + 1
                      const newBarcode = generateBarcode(formData.group_code, t.type_code, formData.dept_code, newSer, formData.start_date)
                      setFormData({
                        ...formData,
                        type_code: t.type_code,
                        type_name: t.name,
                        serial_no: newSer,
                        barcode: newBarcode,
                      })
                      setIsTypeModalOpen(false)
                    }}
                    className="p-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer flex items-center justify-between text-xs"
                  >
                    <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{t.type_code}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">{t.name}</span>
                    <span className="text-[10px] font-mono text-slate-400">ล่าสุด: {t.next_serial}</span>
                  </div>
                ))}
            </div>
          </div>
          <DialogFooter className="p-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsTypeModalOpen(false)}
              className="h-7.5 px-3 text-xs"
            >
              ปิดหน้าต่าง (F12)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 4. SFLVNO: Vendor Lookup Modal */}
      <Dialog open={isVendorModalOpen} onOpenChange={setIsVendorModalOpen}>
        <DialogContent showClose={false} className="max-w-lg bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
          <DialogHeader className="bg-slate-900 text-white p-3 px-4 flex flex-row items-center justify-between shrink-0">
            <DialogTitle className="text-xs font-bold text-white tracking-wide">
              ค้นหาเจ้าหนี้ / ผู้ขาย (F4)
            </DialogTitle>
          </DialogHeader>
          <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={vendorSearch}
              onChange={(e) => setVendorSearch(e.target.value)}
              aria-label="ค้นหารหัสหรือชื่อผู้ขาย"
              className="h-8 text-xs shrink-0"
              autoFocus
            />
            <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded divide-y divide-slate-100 dark:divide-slate-800 max-h-64">
              {vendors
                .filter(
                  (v) =>
                    v.code.toLowerCase().includes(vendorSearch.toLowerCase()) ||
                    v.name.toLowerCase().includes(vendorSearch.toLowerCase())
                )
                .map((v) => (
                  <div
                    key={v.code}
                    onClick={() => {
                      setFormData({ ...formData, vendor_no: v.code, vendor_name: v.name })
                      setIsVendorModalOpen(false)
                    }}
                    className="p-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer flex items-center justify-between text-xs"
                  >
                    <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{v.code}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[320px]">
                      {v.name}
                    </span>
                  </div>
                ))}
            </div>
          </div>
          <DialogFooter className="p-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsVendorModalOpen(false)}
              className="h-7.5 px-3 text-xs"
            >
              ปิดหน้าต่าง (F12)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Fixed AS/400 Footer Navigation (Rule 10: SSM110 Blueprint) ── */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 shadow-lg px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>ระบบทะเบียนทรัพย์สินพร้อมใช้งาน</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="hidden sm:inline text-slate-500 text-[11px]">
            {step === 1 && "💡 F6: บันทึกรายการใหม่ | ดับเบิลคลิกรายการเพื่อดูหรือแก้ไข"}
            {step === 2 && "💡 F4: ค้นหาข้อมูลบริวาร | Enter: ตรวจสอบข้อมูล | F12: กลับ"}
            {step === 3 && "💡 Enter: ยืนยันบันทึก | F12: กลับไปแก้ไข"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {step > 1 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (step === 3) setStep(2)
                else if (step === 2) setStep(1)
              }}
              className="h-8 px-3 text-xs font-medium border-slate-300 dark:border-slate-700"
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1" />
              กลับ (F12)
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (step > 1) setStep(1)
              else router.push("/assets")
            }}
            className="h-8 px-3 text-xs font-medium border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
            ออก (F3)
          </Button>
        </div>
      </footer>
    </div>
  )
}
