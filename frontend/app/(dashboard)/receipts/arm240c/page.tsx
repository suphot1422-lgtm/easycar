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
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Eye,
  Check,
  Receipt,
  FileText,
  CreditCard,
  Building2,
  Calendar,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Coins,
  ShieldCheck,
  RotateCcw,
  Plus,
  HelpCircle,
  Building,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

// AGENTS.md Rule: PAGE_SIZE = 10 according to AS/400 screen standard
const PAGE_SIZE = 10

// Dynamic current AS/400 date helper (DD/MM/YY)
const getTodayAS400Date = () => {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

interface ChequeReturnRow {
  company_code: string
  branch_code: string
  dn_no: string
  seq_no: number
  doc_code: string
  doc_name: string
  return_date: string
  return_date_raw: number
  customer_code: string
  customer_name: string
  customer_address1: string
  customer_address2: string
  customer_eng_name: string
  department_code: string
  department_name: string
  pay_in_type: string
  pay_in_type_desc: string
  cheque_no: string
  bank_code: string
  bank_name: string
  cheque_due_date: string
  cheque_due_date_raw: number
  amount: number
  balance: number
  status: string
  raw_status: string
  is_active: boolean
}

interface ChequeLookupItem {
  company_code: string
  branch_code: string
  cheque_no: string
  cheque_date: string
  bank_code: string
  bank_name: string
  customer_code: string
  customer_name: string
  amount: number
  receipt_no: string
  receipt_date: string
  pay_in_type: string
  status: string
  raw_status: string
}

interface CustomerLookupItem {
  customer_code: string
  customer_name: string
  address: string
  credit_days: number
}

interface DepartmentItem {
  code: string
  name: string
}

interface BankItem {
  code: string
  name: string
}

export default function ARM240CPage() {
  const router = useRouter()

  // ── Master Table & Filter State ──────────────────────────────────────────
  const [items, setItems] = useState<ChequeReturnRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedRow, setSelectedRow] = useState<ChequeReturnRow | null>(null)

  // Filter Bar
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [departmentFilter, setDepartmentFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("all")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [searchText, setSearchText] = useState("")

  // Master Dropdown Data
  const [departments, setDepartments] = useState<DepartmentItem[]>([])
  const [banks, setBanks] = useState<BankItem[]>([])

  // ── Modals State ────────────────────────────────────────────────────────
  // Wizard Modal (SCRN00 -> SCRN01 -> SCRN02 -> SCRN03)
  const [openWizard, setOpenWizard] = useState(false)
  const [wizardStep, setWizardStep] = useState(1) // 1 = Header (SCRN00/01), 2 = Cheque Details (SCRN02), 3 = Confirm (SCRN03)
  const [wizardSaving, setWizardSaving] = useState(false)

  // Wizard Form Fields
  const [formCompanyCode, setFormCompanyCode] = useState("99")
  const [formBranchCode, setFormBranchCode] = useState("00")
  const [formDnNo, setFormDnNo] = useState("")
  const [formAutoDnNo, setFormAutoDnNo] = useState(true)
  const [formActivity, setFormActivity] = useState<"A" | "I">("A")
  const [formReturnDate, setFormReturnDate] = useState(getTodayAS400Date())
  const [formCustomerCode, setFormCustomerCode] = useState("")
  const [formCustomerName, setFormCustomerName] = useState("")
  const [formCustomerAddress1, setFormCustomerAddress1] = useState("")
  const [formCustomerAddress2, setFormCustomerAddress2] = useState("")
  const [formDepartmentCode, setFormDepartmentCode] = useState("11")
  const [formDepartmentName, setFormDepartmentName] = useState("ขายรถยนต์")
  const [formPayInType, setFormPayInType] = useState<"L" | "U">("L")
  const [formChequeNo, setFormChequeNo] = useState("")
  const [formBankCode, setFormBankCode] = useState("")
  const [formBankName, setFormBankName] = useState("")
  const [formChequeDueDate, setFormChequeDueDate] = useState(getTodayAS400Date())
  const [formAmount, setFormAmount] = useState<number>(0)
  const [formLinkOriginalCheque, setFormLinkOriginalCheque] = useState(true)

  // Lookups Modals
  const [openChequeLookup, setOpenChequeLookup] = useState(false)
  const [chequeLookupList, setChequeLookupList] = useState<ChequeLookupItem[]>([])
  const [chequeLookupSearch, setChequeLookupSearch] = useState("")
  const [chequeLookupLoading, setChequeLookupLoading] = useState(false)

  const [openCustomerLookup, setOpenCustomerLookup] = useState(false)
  const [customerLookupList, setCustomerLookupList] = useState<CustomerLookupItem[]>([])
  const [customerLookupSearch, setCustomerLookupSearch] = useState("")
  const [customerLookupLoading, setCustomerLookupLoading] = useState(false)

  // Voucher Print Preview Modal
  const [openVoucherModal, setOpenVoucherModal] = useState(false)
  const [voucherData, setVoucherData] = useState<ChequeReturnRow | null>(null)
  const voucherPrintRef = useRef<HTMLDivElement>(null)

  // ── Initial Load & Dropdowns ─────────────────────────────────────────────
  useEffect(() => {
    // Load Departments
    fetch("/api/v1/receipts/departments/lookup")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setDepartments(data)
        }
      })
      .catch((err) => console.error("Error loading departments:", err))

    // Load Banks
    fetch("/api/v1/receipts/banks/lookup")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setBanks(data)
        }
      })
      .catch((err) => console.error("Error loading banks:", err))
  }, [])

  // ── Fetch Cheque Returns Data ────────────────────────────────────────────
  const fetchChequeReturns = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("limit", String(PAGE_SIZE))
      params.set("offset", String((page - 1) * PAGE_SIZE))
      if (companyCode) params.set("company_code", companyCode)
      if (branchCode) params.set("branch_code", branchCode)
      if (departmentFilter !== "ALL") params.set("department", departmentFilter)
      if (statusFilter !== "all") params.set("status", statusFilter)
      if (fromDate) params.set("from_date", fromDate)
      if (toDate) params.set("to_date", toDate)
      if (searchText.trim()) params.set("search", searchText.trim())

      const res = await fetch(`/api/v1/receipts/cheque-returns?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotal(data.total || 0)
        setTotalAmount(data.total_amount || 0)
        if (data.items && data.items.length > 0) {
          setSelectedRow(data.items[0])
        } else {
          setSelectedRow(null)
        }
      }
    } catch (err) {
      console.error("Error fetching cheque returns:", err)
    } finally {
      setLoading(false)
    }
  }, [page, companyCode, branchCode, departmentFilter, statusFilter, fromDate, toDate, searchText])

  useEffect(() => {
    fetchChequeReturns()
  }, [fetchChequeReturns])

  // ── Keyboard Shortcuts (F1, F3, F4, F6, F8, F9, F12) ────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenNewChequeReturn()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/receipts")
      } else if (e.key === "F4") {
        e.preventDefault()
        handleOpenChequeLookup()
      } else if (e.key === "F6") {
        e.preventDefault()
        if (selectedRow) {
          handleOpenVoucher(selectedRow)
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "F9") {
        e.preventDefault()
        fetchChequeReturns()
      } else if (e.key === "F12") {
        e.preventDefault()
        if (openWizard) setOpenWizard(false)
        if (openVoucherModal) setOpenVoucherModal(false)
        if (openChequeLookup) setOpenChequeLookup(false)
        if (openCustomerLookup) setOpenCustomerLookup(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selectedRow, openWizard, openVoucherModal, openChequeLookup, openCustomerLookup, fetchChequeReturns, router])

  // ── Handle Open Wizard Form ──────────────────────────────────────────────
  const handleOpenNewChequeReturn = () => {
    setWizardStep(1)
    setFormCompanyCode("99")
    setFormBranchCode("00")
    setFormDnNo("")
    setFormAutoDnNo(true)
    setFormActivity("A")
    setFormReturnDate(getTodayAS400Date())
    setFormCustomerCode("")
    setFormCustomerName("")
    setFormCustomerAddress1("")
    setFormCustomerAddress2("")
    setFormDepartmentCode("11")
    setFormDepartmentName("ขายรถยนต์")
    setFormPayInType("L")
    setFormChequeNo("")
    setFormBankCode("")
    setFormBankName("")
    setFormChequeDueDate(getTodayAS400Date())
    setFormAmount(0)
    setFormLinkOriginalCheque(true)
    setOpenWizard(true)
  }

  const handleEditChequeReturn = (row: ChequeReturnRow) => {
    setWizardStep(2)
    setFormCompanyCode(row.company_code || "99")
    setFormBranchCode(row.branch_code || "00")
    setFormDnNo(row.dn_no)
    setFormAutoDnNo(false)
    setFormActivity(row.raw_status === "I" ? "I" : "A")
    setFormReturnDate(row.return_date || getTodayAS400Date())
    setFormCustomerCode(row.customer_code)
    setFormCustomerName(row.customer_name)
    setFormCustomerAddress1(row.customer_address1)
    setFormCustomerAddress2(row.customer_address2)
    setFormDepartmentCode(row.department_code || "11")
    setFormDepartmentName(row.department_name || "")
    setFormPayInType((row.pay_in_type === "U" ? "U" : "L") as "L" | "U")
    setFormChequeNo(row.cheque_no)
    setFormBankCode(row.bank_code)
    setFormBankName(row.bank_name)
    setFormChequeDueDate(row.cheque_due_date || getTodayAS400Date())
    setFormAmount(row.amount || 0)
    setFormLinkOriginalCheque(false)
    setOpenWizard(true)
  }

  // ── Cheque Lookup Logic (F4) ─────────────────────────────────────────────
  const handleOpenChequeLookup = async () => {
    setOpenChequeLookup(true)
    setChequeLookupLoading(true)
    try {
      const res = await fetch(`/api/v1/receipts/cheques?limit=100&status=all`)
      if (res.ok) {
        const data = await res.json()
        setChequeLookupList(data.items || [])
      }
    } catch (err) {
      console.error("Error loading cheques for lookup:", err)
    } finally {
      setChequeLookupLoading(false)
    }
  }

  const handleSelectChequeFromLookup = (chk: ChequeLookupItem) => {
    setFormCustomerCode(chk.customer_code || "")
    setFormCustomerName(chk.customer_name || "")
    setFormChequeNo(chk.cheque_no || "")
    setFormBankCode(chk.bank_code || "")
    setFormBankName(chk.bank_name || "")
    setFormChequeDueDate(chk.cheque_date || getTodayAS400Date())
    setFormAmount(chk.amount || 0)
    setFormPayInType(chk.pay_in_type.includes("ต่างจังหวัด") || chk.pay_in_type === "U" ? "U" : "L")
    setOpenChequeLookup(false)
    if (wizardStep === 1) {
      setWizardStep(2)
    }
  }

  // ── Customer Lookup Logic (F4) ───────────────────────────────────────────
  const handleOpenCustomerLookup = async () => {
    setOpenCustomerLookup(true)
    setCustomerLookupLoading(true)
    try {
      const res = await fetch(`/api/v1/receipts/customers/lookup?search=${encodeURIComponent(customerLookupSearch)}`)
      if (res.ok) {
        const data = await res.json()
        setCustomerLookupList(data.items || [])
      }
    } catch (err) {
      console.error("Error loading customers:", err)
    } finally {
      setCustomerLookupLoading(false)
    }
  }

  const handleSelectCustomer = (c: CustomerLookupItem) => {
    setFormCustomerCode(c.customer_code)
    setFormCustomerName(c.customer_name)
    setFormCustomerAddress1(c.address || "")
    setOpenCustomerLookup(false)
  }

  // ── Auto-fill Customer when typing code ─────────────────────────────────
  const handleCustomerCodeBlur = async () => {
    if (!formCustomerCode.trim()) return
    try {
      const res = await fetch(`/api/v1/receipts/customers/lookup?search=${encodeURIComponent(formCustomerCode.trim())}`)
      if (res.ok) {
        const data = await res.json()
        const found = (data.items || []).find(
          (c: any) => c.customer_code.trim().toLowerCase() === formCustomerCode.trim().toLowerCase()
        )
        if (found) {
          setFormCustomerName(found.customer_name)
          setFormCustomerAddress1(found.address || "")
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  // ── Save Cheque Return (SUBR03 / POST) ────────────────────────────────────
  const handleSaveChequeReturn = async () => {
    if (!formCustomerCode.trim()) {
      alert("กรุณาระบุรหัสลูกค้า")
      return
    }
    if (!formChequeNo.trim()) {
      alert("กรุณาระบุเลขที่เช็ค")
      return
    }
    if (!formAmount || formAmount <= 0) {
      alert("กรุณาระบุจำนวนเงินเช็คที่ถูกต้อง")
      return
    }

    setWizardSaving(true)
    try {
      const payload = {
        company_code: formCompanyCode,
        branch_code: formBranchCode,
        dn_no: formAutoDnNo ? "" : formDnNo.trim(),
        activity: formActivity,
        return_date: formReturnDate,
        customer_code: formCustomerCode.trim(),
        department_code: formDepartmentCode,
        pay_in_type: formPayInType,
        cheque_no: formChequeNo.trim(),
        bank_code: formBankCode.trim(),
        cheque_due_date: formChequeDueDate,
        amount: Number(formAmount),
        link_original_cheque: formLinkOriginalCheque,
      }

      const res = await fetch("/api/v1/receipts/cheque-returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const result = await res.json()
        alert(result.message || "บันทึกข้อมูลเรียบร้อยแล้ว")
        setOpenWizard(false)
        fetchChequeReturns()

        // Prompt to print voucher
        if (result.dn_no) {
          const detailRes = await fetch(`/api/v1/receipts/cheque-returns/${result.dn_no}`)
          if (detailRes.ok) {
            const rowData = await detailRes.json()
            setVoucherData(rowData)
            setOpenVoucherModal(true)
          }
        }
      } else {
        const err = await res.json()
        alert(err.detail || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setWizardSaving(false)
    }
  }

  // ── Toggle Status (Active / Inactive) ────────────────────────────────────
  const handleToggleStatus = async (row: ChequeReturnRow) => {
    const actionText = row.is_active ? "ยกเลิกเอกสารนี้ (Inactive)" : "เปิดใช้งานเอกสารนี้ (Active)"
    if (!confirm(`คุณต้องการ ${actionText} ใช่หรือไม่?`)) return

    try {
      const res = await fetch(`/api/v1/receipts/cheque-returns/${row.dn_no}/toggle-status`, {
        method: "POST",
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "อัปเดตสถานะสำเร็จ")
        fetchChequeReturns()
      } else {
        alert("เกิดข้อผิดพลาดในการเปลี่ยนสถานะ")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    }
  }

  // ── Print Voucher Preview Modal ──────────────────────────────────────────
  const handleOpenVoucher = (row: ChequeReturnRow) => {
    setVoucherData(row)
    setOpenVoucherModal(true)
  }

  const handlePrintVoucher = () => {
    printElement("arm240c-voucher-area", `ใบแจ้งหนี้เช็คคืน_${voucherData?.dn_no || ""}`)
  }

  // ── Export Report to Excel ───────────────────────────────────────────────
  const handleExportExcel = () => {
    if (items.length === 0) {
      alert("ไม่มีข้อมูลสำหรับส่งออก")
      return
    }

    exportReportToExcel({
      reportCode: "ARM240C",
      reportTitle: "รายงานเดบิตโน้ตเช็คคืน (Debit Note Cheque Return Report)",
      params: {
        บริษัท: "99 — บ.ระยองอีซูซุเซลส์ จก.",
        สาขา: "00 — สำนักงานใหญ่",
        แผนก: departmentFilter === "ALL" ? "ทุกแผนก" : departmentFilter,
        สถานะ: statusFilter === "all" ? "ทั้งหมด" : statusFilter === "A" ? "ปกติ" : "ยกเลิก",
        ช่วงวันที่: fromDate && toDate ? `${fromDate} - ${toDate}` : "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "เลขที่ใบแจ้งหนี้เช็คคืน",
        "วันที่เอกสาร",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "แผนก",
        "เลขที่เช็ค",
        "ธนาคาร",
        "วันครบกำหนด",
        "จำนวนเงิน (บาท)",
        "ประเภท",
        "สถานะ",
      ],
      rows: items.map((r, idx) => [
        (page - 1) * PAGE_SIZE + idx + 1,
        r.dn_no,
        r.return_date,
        r.customer_code,
        r.customer_name,
        r.department_name || r.department_code,
        r.cheque_no,
        r.bank_name || r.bank_code,
        r.cheque_due_date,
        r.amount,
        r.pay_in_type_desc,
        r.status,
      ]),
      summary: {
        "จำนวนรายการ": total,
        "ยอดเงินรวมทั้งสิ้น": totalAmount,
      },
    })
  }

  // Total pages
  const totalPages = Math.ceil(total / PAGE_SIZE) || 1

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-950">
      {/* ── Top Header Bar ────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b px-4 py-2.5 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-2">
          <div className="bg-amber-100 dark:bg-amber-950 p-1.5 rounded-lg border border-amber-300 dark:border-amber-800">
            <RotateCcw className="h-5 w-5 text-amber-700 dark:text-amber-400" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>ARM240C - บันทึกเดบิตโน้ตเช็คคืน</span>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                (Process Debit Note Cheque Return)
              </span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ISZLIB/CUSSRC/ARM240 • รหัสเอกสาร 135 (D/N Cheque Return - As Request)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleOpenNewChequeReturn}
            className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs text-xs h-8 gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>เพิ่มใบแจ้งหนี้เช็คคืน (F1)</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={handleExportExcel}
            className="text-xs h-8 gap-1 text-slate-700 dark:text-slate-200 border-slate-300"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            <span>Excel (F8)</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={fetchChequeReturns}
            disabled={loading}
            className="text-xs h-8 gap-1 text-slate-700 dark:text-slate-200 border-slate-300"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin text-blue-600")} />
            <span>รีเฟรช (F9)</span>
          </Button>
        </div>
      </div>

      {/* ── 2-Row AS/400 Filter Bar ───────────────────────────────── */}
      <div className="bg-slate-100 dark:bg-slate-900/60 border-b px-4 py-2 text-xs space-y-2">
        {/* Row 1: Company, Branch, Doc Code, Department */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">รหัสเอกสาร:</span>
            <span className="text-red-700 dark:text-red-400 font-bold bg-white dark:bg-slate-800 px-2 py-0.5 rounded border text-xs">
              135 — เช็คคืน (D/N Cheque Return)
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">บริษัท:</span>
            <span className="text-red-700 dark:text-red-400 font-bold bg-white dark:bg-slate-800 px-2 py-0.5 rounded border text-xs">
              99 — บ.ระยองอีซูซุเซลส์ จก.
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">สาขา:</span>
            <span className="text-red-700 dark:text-red-400 font-bold bg-white dark:bg-slate-800 px-2 py-0.5 rounded border text-xs">
              00 — สำนักงานใหญ่
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">แผนก:</span>
            <select
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 px-2 rounded border bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 border-slate-300 focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทุกแผนก (All)</option>
              {departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Search, Status, Date Range */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value)
                setPage(1)
              }}
              className="h-7 pl-8 pr-2 text-xs bg-white dark:bg-slate-800 border-slate-300"
              onFocus={(e) => e.target.select()}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">สถานะ:</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 px-2 rounded border bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 border-slate-300"
            >
              <option value="all">ทั้งหมด (All)</option>
              <option value="A">ปกติ (Active)</option>
              <option value="I">ยกเลิก (Inactive)</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">จากวันที่:</span>
            <div className="w-28">
              <AS400DatePicker
                value={fromDate}
                onChange={(d) => {
                  setFromDate(d)
                  setPage(1)
                }}
              />
            </div>
            <span className="text-slate-400">-</span>
            <span className="text-slate-500 font-medium">ถึง:</span>
            <div className="w-28">
              <AS400DatePicker
                value={toDate}
                onChange={(d) => {
                  setToDate(d)
                  setPage(1)
                }}
              />
            </div>
          </div>

          {(searchText || fromDate || toDate || departmentFilter !== "ALL" || statusFilter !== "all") && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchText("")
                setFromDate("")
                setToDate("")
                setDepartmentFilter("ALL")
                setStatusFilter("all")
                setPage(1)
              }}
              className="text-xs h-7 text-slate-500 hover:text-slate-800"
            >
              ล้างค่า
            </Button>
          )}

          <div className="ml-auto text-xs text-slate-500 font-medium flex items-center gap-3">
            <span>
              จำนวน: <strong className="text-slate-900 dark:text-slate-100">{total}</strong> รายการ
            </span>
            <span>•</span>
            <span>
              ยอดเงินรวม: <strong className="text-blue-700 dark:text-blue-400 font-mono">{formatCurrency(totalAmount)}</strong> บาท
            </span>
          </div>
        </div>
      </div>

      {/* ── Main Data Table ───────────────────────────────────────── */}
      <div className="flex-1 overflow-auto p-3">
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900 shadow-xs">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="text-xs">
                <TableHead className="w-12 text-center font-bold">#</TableHead>
                <TableHead className="w-32 text-center font-bold">เลขที่ใบแจ้งหนี้เช็คคืน</TableHead>
                <TableHead className="w-24 text-center font-bold">วันที่แจ้งหนี้</TableHead>
                <TableHead className="w-28 font-bold">รหัสลูกค้า</TableHead>
                <TableHead className="min-w-[180px] font-bold">ชื่อลูกค้า</TableHead>
                <TableHead className="w-28 font-bold">แผนก</TableHead>
                <TableHead className="w-28 text-center font-bold">เลขที่เช็ค</TableHead>
                <TableHead className="w-28 font-bold">ธนาคาร</TableHead>
                <TableHead className="w-24 text-center font-bold">วันครบกำหนด</TableHead>
                <TableHead className="w-32 text-right font-bold">จำนวนเงิน (บาท)</TableHead>
                <TableHead className="w-24 text-center font-bold">ประเภท</TableHead>
                <TableHead className="w-24 text-center font-bold">สถานะ</TableHead>
                <TableHead className="w-28 text-center font-bold">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="text-center py-12 text-slate-500">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto text-blue-500 mb-2" />
                    <span>กำลังโหลดข้อมูลเดบิตโน้ตเช็คคืน...</span>
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="text-center py-12 text-slate-400">
                    <AlertCircle className="h-7 w-7 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                      ไม่พบข้อมูลใบแจ้งหนี้เดบิตโน้ตเช็คคืน
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      สามารถกดปุ่ม "เพิ่มใบแจ้งหนี้เช็คคืน (F1)" เพื่อสร้างเอกสารใหม่
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                items.map((row, idx) => {
                  const isSelected = selectedRow?.dn_no === row.dn_no
                  return (
                    <TableRow
                      key={`${row.dn_no}-${row.seq_no}`}
                      onClick={() => setSelectedRow(row)}
                      onDoubleClick={() => handleOpenVoucher(row)}
                      className={cn(
                        "text-xs cursor-pointer transition-colors hover:bg-blue-50/60 dark:hover:bg-blue-950/30",
                        isSelected && "bg-blue-50/90 dark:bg-blue-950/60 border-l-4 border-l-blue-600"
                      )}
                      title="ดับเบิลคลิกเพื่อพิมพ์ใบแจ้งหนี้เดบิตโน้ตเช็คคืน"
                    >
                      <TableCell className="text-center text-slate-500 font-mono">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-600 dark:text-blue-400">
                        {row.dn_no}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {row.return_date || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-slate-700 dark:text-slate-300 font-semibold">
                        {row.customer_code}
                      </TableCell>
                      <TableCell className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]" title={row.customer_name}>
                        {row.customer_name}
                      </TableCell>
                      <TableCell className="text-slate-600 dark:text-slate-300 text-xs">
                        {row.department_name || row.department_code}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-amber-700 dark:text-amber-400">
                        {row.cheque_no || "-"}
                      </TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300 text-xs">
                        {row.bank_name || row.bank_code}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {row.cheque_due_date || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        {formatCurrency(row.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="text-[10px] py-0 px-1 font-normal border-slate-300">
                          {row.pay_in_type === "L" ? "ในเขต" : "ต่างจังหวัด"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={row.is_active ? "default" : "destructive"}
                          className={cn(
                            "text-[10px] py-0 px-1.5 font-medium shadow-2xs",
                            row.is_active
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300"
                              : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border-red-300"
                          )}
                        >
                          {row.is_active ? "ปกติ (A)" : "ยกเลิก (I)"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleOpenVoucher(row)}
                            className="h-6 w-6 text-slate-500 hover:text-blue-600"
                            title="พิมพ์ใบแจ้งหนี้เช็คคืน"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleEditChequeReturn(row)}
                            className="h-6 w-6 text-slate-500 hover:text-emerald-600"
                            title="แก้ไขข้อมูล"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleToggleStatus(row)}
                            className={cn(
                              "h-6 w-6",
                              row.is_active ? "text-slate-400 hover:text-red-600" : "text-slate-400 hover:text-emerald-600"
                            )}
                            title={row.is_active ? "ยกเลิกรายการนี้" : "เปิดใช้งานรายการนี้"}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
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
      </div>

      {/* ── Sticky Bottom Bar: Pagination & AS/400 Function Keys ─── */}
      <div className="bg-white dark:bg-slate-900 border-t px-4 py-2 flex flex-wrap items-center justify-between shadow-lg z-20 gap-2">
        {/* Pagination Controls */}
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>
            หน้า {page} จาก {totalPages} (ทั้งหมด {total} รายการ)
          </span>
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="outline"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="h-7 w-7"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="icon"
              variant="outline"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="h-7 w-7"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Function Keys Bar per AS/400 */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            size="sm"
            onClick={handleOpenNewChequeReturn}
            className="text-xs h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-mono gap-1"
          >
            <span className="font-bold bg-black/20 px-1 rounded text-[10px]">F1</span>
            <span>บันทึกเดบิตโน้ตเช็คคืน</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => router.push("/receipts")}
            className="text-xs h-7 px-2.5 border-slate-300 font-mono gap-1 text-slate-700 dark:text-slate-200"
          >
            <span className="font-bold bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">F3</span>
            <span>กลับเมนูหลัก</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={handleOpenChequeLookup}
            className="text-xs h-7 px-2.5 border-slate-300 font-mono gap-1 text-slate-700 dark:text-slate-200"
          >
            <span className="font-bold bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">F4</span>
            <span>ค้นหาเช็คในระบบ</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => selectedRow && handleOpenVoucher(selectedRow)}
            disabled={!selectedRow}
            className="text-xs h-7 px-2.5 border-slate-300 font-mono gap-1 text-slate-700 dark:text-slate-200"
          >
            <span className="font-bold bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">F6</span>
            <span>พิมพ์ใบเดบิตโน้ต</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={handleExportExcel}
            className="text-xs h-7 px-2.5 border-slate-300 font-mono gap-1 text-slate-700 dark:text-slate-200"
          >
            <span className="font-bold bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">F8</span>
            <span>ส่งออก Excel</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={fetchChequeReturns}
            className="text-xs h-7 px-2.5 border-slate-300 font-mono gap-1 text-slate-700 dark:text-slate-200"
          >
            <span className="font-bold bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">F9</span>
            <span>รีเฟรช</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setOpenWizard(false)}
            className="text-xs h-7 px-2.5 border-slate-300 font-mono gap-1 text-slate-700 dark:text-slate-200"
          >
            <span className="font-bold bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">F12</span>
            <span>ยกเลิก</span>
          </Button>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ── AS/400 Cheque Return Wizard Modal (SCRN00 - SCRN03) ─────── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      <Dialog open={openWizard} onOpenChange={setOpenWizard}>
        <DialogContent className="max-w-2xl p-0 overflow-hidden bg-white dark:bg-slate-900 border shadow-2xl">
          <DialogHeader className="bg-slate-100 dark:bg-slate-800/80 px-6 py-3 border-b">
            <DialogTitle className="text-sm font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="bg-amber-600 text-white font-mono text-xs px-2 py-0.5 rounded">
                  ARM240
                </span>
                <span>บันทึกเดบิตโน้ตเช็คคืน (Process Debit Note Cheque Return)</span>
              </span>
              <span className="text-xs font-normal text-slate-500 font-mono">
                ขั้นตอนที่ {wizardStep} จาก 3
              </span>
            </DialogTitle>
          </DialogHeader>

          {/* Stepper Wizard Bar */}
          <div className="bg-slate-50 dark:bg-slate-900 px-6 py-2 border-b flex items-center justify-between text-xs">
            <div className={cn("flex items-center gap-1.5 font-medium", wizardStep === 1 ? "text-blue-600 font-bold" : "text-slate-400")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[10px] text-white", wizardStep === 1 ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700")}>1</span>
              <span>หัวเอกสาร (SCRN01)</span>
            </div>
            <ArrowRight className="h-3 w-3 text-slate-300" />
            <div className={cn("flex items-center gap-1.5 font-medium", wizardStep === 2 ? "text-blue-600 font-bold" : "text-slate-400")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[10px] text-white", wizardStep === 2 ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700")}>2</span>
              <span>รายละเอียดเช็คคืน (SCRN02)</span>
            </div>
            <ArrowRight className="h-3 w-3 text-slate-300" />
            <div className={cn("flex items-center gap-1.5 font-medium", wizardStep === 3 ? "text-blue-600 font-bold" : "text-slate-400")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[10px] text-white", wizardStep === 3 ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700")}>3</span>
              <span>ยืนยันบันทึก (SCRN03)</span>
            </div>
          </div>

          <div className="p-6 text-xs space-y-4 max-h-[70vh] overflow-y-auto">
            {/* ── STEP 1: SCRN00 & SCRN01 Header ── */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 p-3 rounded-lg text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
                  <Coins className="h-4 w-4 mt-0.5 text-blue-600 shrink-0" />
                  <div>
                    <p className="font-semibold">โปรแกรมบันทึกเดบิตโน้ตเช็คคืน (ARM240)</p>
                    <p className="text-[11px] text-blue-700 dark:text-blue-300 mt-0.5">
                      ใช้สำหรับบันทึกตั้งหนี้เช็คคืนของลูกค้า เพื่อให้ลูกหนี้กลับมามียอดค้างชำระ และตัดสถานะเช็คในระบบ
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-slate-500 font-medium block mb-1">รหัสเอกสาร</label>
                    <div className="text-red-700 dark:text-red-400 font-bold bg-slate-100 dark:bg-slate-800 p-2 rounded border text-xs">
                      135 — เช็คคืน (D/N Cheque Return)
                    </div>
                  </div>

                  <div>
                    <label className="text-slate-500 font-medium block mb-1">บริษัท / สาขา</label>
                    <div className="text-red-700 dark:text-red-400 font-bold bg-slate-100 dark:bg-slate-800 p-2 rounded border text-xs">
                      99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
                    </div>
                  </div>
                </div>

                <div className="border-t pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-700 dark:text-slate-300 font-bold">
                      เลขที่ใบแจ้งหนี้เช็คคืน (D/N Cheque Return No.)
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-slate-600">
                      <input
                        type="checkbox"
                        checked={formAutoDnNo}
                        onChange={(e) => {
                          setFormAutoDnNo(e.target.checked)
                          if (e.target.checked) setFormDnNo("")
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>สร้างเลขที่อัตโนมัติ (Auto-generate)</span>
                    </label>
                  </div>

                  {!formAutoDnNo ? (
                    <Input
                      value={formDnNo}
                      onChange={(e) => setFormDnNo(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                      maxLength={6}
                      className="font-mono text-base font-bold text-center tracking-widest text-blue-700 dark:text-blue-400 h-10"
                      onFocus={(e) => e.target.select()}
                    />
                  ) : (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-dashed text-center text-slate-500 font-mono">
                      [ ระบบจะสร้างเลขที่ 6 หลักถัดไปให้อัตโนมัติเมื่อกดบันทึก ]
                    </div>
                  )}
                </div>

                {/* Quick Shortcut to F4 Cheque Lookup */}
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3 rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-amber-600" />
                    <span className="text-amber-900 dark:text-amber-200 font-medium">
                      ต้องการดึงข้อมูลจากเช็คที่รับไว้ในระบบหรือไม่?
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleOpenChequeLookup}
                    className="h-7 text-xs border-amber-300 text-amber-900 hover:bg-amber-100"
                  >
                    <span>F4 ค้นหาจากเช็คในระบบ</span>
                  </Button>
                </div>
              </div>
            )}

            {/* ── STEP 2: SCRN02 Cheque Details ── */}
            {wizardStep === 2 && (
              <div className="space-y-4">
                {/* Header summary strip */}
                <div className="flex items-center justify-between p-2.5 bg-slate-100 dark:bg-slate-800 rounded border text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">เลขที่เดบิตโน้ต:</span>
                    <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                      {formAutoDnNo ? "[สร้างอัตโนมัติ]" : formDnNo || "[สร้างอัตโนมัติ]"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">สถานะบันทึก:</span>
                    <div className="flex items-center gap-1 bg-white dark:bg-slate-700 p-0.5 rounded border">
                      <button
                        type="button"
                        onClick={() => setFormActivity("A")}
                        className={cn(
                          "px-2 py-0.5 rounded text-[11px] font-medium transition-all",
                          formActivity === "A" ? "bg-emerald-600 text-white font-bold" : "text-slate-600"
                        )}
                      >
                        A — ปกติ (Active)
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormActivity("I")}
                        className={cn(
                          "px-2 py-0.5 rounded text-[11px] font-medium transition-all",
                          formActivity === "I" ? "bg-red-600 text-white font-bold" : "text-slate-600"
                        )}
                      >
                        I — ยกเลิก (Inactive)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-700 dark:text-slate-300 font-bold block mb-1">
                      วันที่บันทึกเช็คคืน (Cheque Return Date)
                    </label>
                    <AS400DatePicker
                      value={formReturnDate}
                      onChange={setFormReturnDate}
                    />
                  </div>

                  <div>
                    <label className="text-slate-700 dark:text-slate-300 font-bold block mb-1">
                      แผนก (Department Code)
                    </label>
                    <select
                      value={formDepartmentCode}
                      onChange={(e) => {
                        setFormDepartmentCode(e.target.value)
                        const dep = departments.find((d) => d.code === e.target.value)
                        if (dep) setFormDepartmentName(dep.name)
                      }}
                      className="w-full h-8 px-2 rounded border bg-white dark:bg-slate-800 text-xs border-slate-300"
                    >
                      {departments.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Customer Information Section */}
                <div className="border rounded-lg p-3 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-700 dark:text-slate-300 font-bold">
                      ข้อมูลลูกค้า (Customer Details)
                    </label>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleOpenCustomerLookup}
                      className="h-6 text-[11px] px-2 gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                    >
                      <Search className="h-3 w-3" />
                      <span>F4 ค้นหาลูกค้า</span>
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">รหัสลูกค้า</span>
                      <Input
                        value={formCustomerCode}
                        onChange={(e) => setFormCustomerCode(e.target.value.slice(0, 7))}
                        onBlur={handleCustomerCodeBlur}
                        maxLength={7}
                        className="h-8 font-mono font-bold"
                        onFocus={(e) => e.target.select()}
                      />
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-500 block mb-0.5">ชื่อลูกค้า</span>
                      <Input
                        value={formCustomerName}
                        onChange={(e) => setFormCustomerName(e.target.value)}
                        className="h-8 font-medium text-slate-800 dark:text-slate-200"
                        onFocus={(e) => e.target.select()}
                      />
                    </div>
                  </div>

                  {formCustomerAddress1 && (
                    <div className="text-[11px] text-slate-500 bg-white dark:bg-slate-900 p-2 rounded border">
                      <strong>ที่อยู่:</strong> {formCustomerAddress1} {formCustomerAddress2}
                    </div>
                  )}
                </div>

                {/* Cheque Information Section */}
                <div className="border rounded-lg p-3 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-700 dark:text-slate-300 font-bold">
                      ข้อมูลเช็คที่คืน (Cheque Information)
                    </label>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleOpenChequeLookup}
                      className="h-6 text-[11px] px-2 gap-1 border-amber-300 text-amber-700 hover:bg-amber-50"
                    >
                      <Search className="h-3 w-3" />
                      <span>F4 เลือกจากเช็คในระบบ</span>
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">เลขที่เช็ค (8 ตัว)</span>
                      <Input
                        value={formChequeNo}
                        onChange={(e) => setFormChequeNo(e.target.value.slice(0, 8))}
                        maxLength={8}
                        className="h-8 font-mono font-bold text-amber-700 dark:text-amber-400"
                        onFocus={(e) => e.target.select()}
                      />
                    </div>

                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">ธนาคาร</span>
                      <select
                        value={formBankCode}
                        onChange={(e) => {
                          setFormBankCode(e.target.value)
                          const b = banks.find((item) => item.code === e.target.value)
                          if (b) setFormBankName(b.name)
                        }}
                        className="w-full h-8 px-2 rounded border bg-white dark:bg-slate-800 text-xs border-slate-300"
                      >
                        <option value="">เลือกธนาคาร</option>
                        {banks.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.code} — {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">วันครบกำหนดหน้าเช็ค</span>
                      <AS400DatePicker
                        value={formChequeDueDate}
                        onChange={setFormChequeDueDate}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">ประเภทการรับเงิน (Payin Type)</span>
                      <div className="flex items-center gap-3 h-8 px-2 border rounded bg-white dark:bg-slate-800">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="payin_type"
                            value="L"
                            checked={formPayInType === "L"}
                            onChange={() => setFormPayInType("L")}
                            className="text-blue-600 focus:ring-blue-500"
                          />
                          <span>L — ในเขต (Local)</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="payin_type"
                            value="U"
                            checked={formPayInType === "U"}
                            onChange={() => setFormPayInType("U")}
                            className="text-blue-600 focus:ring-blue-500"
                          />
                          <span>U — ต่างจังหวัด (Country)</span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <span className="text-[11px] text-slate-500 font-bold block mb-0.5">
                        จำนวนเงินเช็คคืน (บาท) *
                      </span>
                      <Input
                        type="number"
                        step="0.01"
                        value={formAmount === 0 ? "0.00" : formAmount}
                        onChange={(e) => setFormAmount(parseFloat(e.target.value) || 0)}
                        className="h-8 font-mono font-bold text-right text-base text-blue-700 dark:text-blue-400"
                        onFocus={(e) => e.target.select()}
                      />
                    </div>
                  </div>

                  {formAmount > 0 && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 text-right bg-blue-50/50 dark:bg-blue-950/20 px-2 py-1 rounded">
                      ({thaiBahtText(formAmount)})
                    </div>
                  )}
                </div>

                <div className="pt-1">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={formLinkOriginalCheque}
                      onChange={(e) => setFormLinkOriginalCheque(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      อัปเดตสถานะเช็คต้นทางในระบบเป็นเช็คคืน (Status R - Returned Cheque) อัตโนมัติ
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* ── STEP 3: SCRN03 Confirmation ── */}
            {wizardStep === 3 && (
              <div className="space-y-4">
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 rounded-lg text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
                  <div>
                    <p className="font-bold">ตรวจสอบความถูกต้องก่อนบันทึกเข้าระบบ (SCRN03)</p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      ระบบจะทำการปรับปรุงไฟล์ BIKAM1 (Doc Code 135), BIKRT2, และสะสมยอดหนี้เช็คคืนใน BIKAM3
                    </p>
                  </div>
                </div>

                <div className="border rounded-lg overflow-hidden bg-white dark:bg-slate-900">
                  <table className="w-full text-xs">
                    <tbody>
                      <tr className="border-b bg-slate-50 dark:bg-slate-800/60">
                        <td className="p-2.5 font-medium text-slate-500 w-1/3">รหัสและประเภทเอกสาร:</td>
                        <td className="p-2.5 font-bold text-slate-900 dark:text-slate-100">
                          135 — เช็คคืน (D/N Cheque Return)
                        </td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-2.5 font-medium text-slate-500">เลขที่ใบแจ้งหนี้เช็คคืน:</td>
                        <td className="p-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formAutoDnNo ? "[สร้างอัตโนมัติ]" : formDnNo}
                        </td>
                      </tr>
                      <tr className="border-b bg-slate-50 dark:bg-slate-800/60">
                        <td className="p-2.5 font-medium text-slate-500">วันที่บันทึกเช็คคืน:</td>
                        <td className="p-2.5 font-mono font-bold">{formReturnDate}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-2.5 font-medium text-slate-500">ลูกค้า:</td>
                        <td className="p-2.5 font-medium text-slate-900 dark:text-slate-100">
                          <span className="font-mono font-bold text-blue-600 mr-2">{formCustomerCode}</span>
                          {formCustomerName}
                        </td>
                      </tr>
                      <tr className="border-b bg-slate-50 dark:bg-slate-800/60">
                        <td className="p-2.5 font-medium text-slate-500">แผนก:</td>
                        <td className="p-2.5">{formDepartmentCode} — {formDepartmentName}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-2.5 font-medium text-slate-500">เลขที่เช็คและธนาคาร:</td>
                        <td className="p-2.5">
                          <span className="font-mono font-bold text-amber-700 dark:text-amber-400 mr-2">
                            {formChequeNo}
                          </span>
                          ธนาคาร {formBankName || formBankCode} (ครบกำหนด {formChequeDueDate})
                        </td>
                      </tr>
                      <tr className="border-b bg-slate-50 dark:bg-slate-800/60">
                        <td className="p-2.5 font-medium text-slate-500">ประเภทการรับเงิน:</td>
                        <td className="p-2.5">{formPayInType === "L" ? "ในเขต (Local)" : "ต่างจังหวัด (Country)"}</td>
                      </tr>
                      <tr className="bg-blue-50/50 dark:bg-blue-950/40">
                        <td className="p-3 font-bold text-slate-800 dark:text-slate-200 text-sm">
                          จำนวนเงินเช็คคืน:
                        </td>
                        <td className="p-3">
                          <div className="font-mono font-bold text-blue-700 dark:text-blue-400 text-base">
                            {formatCurrency(formAmount)} บาท
                          </div>
                          <div className="text-[11px] text-slate-500">
                            ({thaiBahtText(formAmount)})
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="bg-slate-100 dark:bg-slate-800/80 px-6 py-3 border-t flex items-center justify-between sm:justify-between">
            <div>
              {wizardStep > 1 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setWizardStep((s) => s - 1)}
                  disabled={wizardSaving}
                  className="text-xs h-8 gap-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>ย้อนกลับ (F12)</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setOpenWizard(false)}
                disabled={wizardSaving}
                className="text-xs h-8"
              >
                ยกเลิก
              </Button>

              {wizardStep < 3 ? (
                <Button
                  size="sm"
                  onClick={() => setWizardStep((s) => s + 1)}
                  className="text-xs h-8 bg-blue-600 hover:bg-blue-700 text-white gap-1"
                >
                  <span>ถัดไป</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={handleSaveChequeReturn}
                  disabled={wizardSaving}
                  className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-sm font-bold"
                >
                  {wizardSaving ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>ยืนยันบันทึกข้อมูล (Enter)</span>
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ── F4 Cheque Lookup Modal ─────────────────────────────────── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      <Dialog open={openChequeLookup} onOpenChange={setOpenChequeLookup}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden bg-white dark:bg-slate-900 border shadow-2xl">
          <DialogHeader className="bg-slate-100 dark:bg-slate-800 px-6 py-3 border-b flex items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-amber-600" />
              <span>ค้นหาเช็คในระบบ (F4 Cheque Lookup)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="พิมพ์เลขที่เช็ค, รหัส/ชื่อลูกค้า, ธนาคาร..."
                  value={chequeLookupSearch}
                  onChange={(e) => setChequeLookupSearch(e.target.value)}
                  className="h-8 pl-8 text-xs"
                  onFocus={(e) => e.target.select()}
                />
              </div>
            </div>

            <div className="border rounded-md overflow-hidden max-h-[50vh] overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                  <TableRow className="text-xs">
                    <TableHead className="w-24 text-center font-bold">เลขที่เช็ค</TableHead>
                    <TableHead className="w-24 text-center font-bold">วันที่หน้าเช็ค</TableHead>
                    <TableHead className="w-24 font-bold">ธนาคาร</TableHead>
                    <TableHead className="w-24 font-bold">รหัสลูกค้า</TableHead>
                    <TableHead className="min-w-[150px] font-bold">ชื่อลูกค้า</TableHead>
                    <TableHead className="w-28 text-right font-bold">ยอดเงิน (บาท)</TableHead>
                    <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                    <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {chequeLookupLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                        <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-1" />
                        <span>กำลังค้นหาข้อมูลเช็ค...</span>
                      </TableCell>
                    </TableRow>
                  ) : chequeLookupList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-slate-400">
                        ไม่พบข้อมูลเช็คในระบบ
                      </TableCell>
                    </TableRow>
                  ) : (
                    chequeLookupList
                      .filter((c) => {
                        if (!chequeLookupSearch.trim()) return true
                        const s = chequeLookupSearch.toLowerCase()
                        return (
                          c.cheque_no?.toLowerCase().includes(s) ||
                          c.customer_code?.toLowerCase().includes(s) ||
                          c.customer_name?.toLowerCase().includes(s) ||
                          c.bank_name?.toLowerCase().includes(s)
                        )
                      })
                      .map((chk) => (
                        <TableRow
                          key={chk.cheque_no}
                          onClick={() => handleSelectChequeFromLookup(chk)}
                          className="text-xs cursor-pointer hover:bg-amber-50/70 dark:hover:bg-amber-950/30"
                        >
                          <TableCell className="font-mono font-bold text-center text-amber-700 dark:text-amber-400">
                            {chk.cheque_no}
                          </TableCell>
                          <TableCell className="text-center font-mono">{chk.cheque_date}</TableCell>
                          <TableCell className="truncate max-w-[100px]">{chk.bank_name || chk.bank_code}</TableCell>
                          <TableCell className="font-mono">{chk.customer_code}</TableCell>
                          <TableCell className="truncate max-w-[150px] font-medium">{chk.customer_name}</TableCell>
                          <TableCell className="text-right font-mono font-bold">
                            {formatCurrency(chk.amount)}
                          </TableCell>
                          <TableCell className="text-center text-[10px]">
                            <Badge variant="outline" className="text-[10px] py-0 px-1">
                              {chk.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleSelectChequeFromLookup(chk)
                              }}
                              className="h-6 w-12 text-[10px] bg-blue-50 text-blue-700 hover:bg-blue-100"
                            >
                              เลือก
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter className="bg-slate-100 dark:bg-slate-800 px-6 py-2 border-t">
            <Button size="sm" variant="outline" onClick={() => setOpenChequeLookup(false)} className="text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ── F4 Customer Lookup Modal ───────────────────────────────── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      <Dialog open={openCustomerLookup} onOpenChange={setOpenCustomerLookup}>
        <DialogContent className="max-w-2xl p-0 overflow-hidden bg-white dark:bg-slate-900 border shadow-2xl">
          <DialogHeader className="bg-slate-100 dark:bg-slate-800 px-6 py-3 border-b">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="h-4 w-4 text-blue-600" />
              <span>ค้นหาลูกค้า (F4 Customer Lookup - SFLCNO)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="พิมพ์รหัสหรือชื่อลูกค้า..."
                  value={customerLookupSearch}
                  onChange={(e) => setCustomerLookupSearch(e.target.value)}
                  className="h-8 pl-8 text-xs"
                  onKeyDown={(e) => e.key === "Enter" && handleOpenCustomerLookup()}
                  onFocus={(e) => e.target.select()}
                />
              </div>
              <Button size="sm" onClick={handleOpenCustomerLookup} className="h-8 text-xs">
                ค้นหา
              </Button>
            </div>

            <div className="border rounded-md overflow-hidden max-h-[50vh] overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                  <TableRow className="text-xs">
                    <TableHead className="w-28 font-bold">รหัสลูกค้า</TableHead>
                    <TableHead className="font-bold">ชื่อลูกค้า</TableHead>
                    <TableHead className="w-48 font-bold">ที่อยู่</TableHead>
                    <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customerLookupLoading ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-slate-500">
                        <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-1" />
                        <span>กำลังค้นหาข้อมูลลูกค้า...</span>
                      </TableCell>
                    </TableRow>
                  ) : customerLookupList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-slate-400">
                        ไม่พบข้อมูลลูกค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    customerLookupList.map((c) => (
                      <TableRow
                        key={c.customer_code}
                        onClick={() => handleSelectCustomer(c)}
                        className="text-xs cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/40"
                      >
                        <TableCell className="font-mono font-bold text-blue-600 dark:text-blue-400">
                          {c.customer_code}
                        </TableCell>
                        <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                          {c.customer_name}
                        </TableCell>
                        <TableCell className="text-slate-500 truncate max-w-[200px] text-[11px]">
                          {c.address}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSelectCustomer(c)
                            }}
                            className="h-6 w-12 text-[10px] bg-blue-50 text-blue-700 hover:bg-blue-100"
                          >
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter className="bg-slate-100 dark:bg-slate-800 px-6 py-2 border-t">
            <Button size="sm" variant="outline" onClick={() => setOpenCustomerLookup(false)} className="text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ── Voucher Print Preview Modal (ARM240P) ───────────────────── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      <Dialog open={openVoucherModal} onOpenChange={setOpenVoucherModal}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden bg-slate-100 dark:bg-slate-950 border shadow-2xl">
          <DialogHeader className="bg-white dark:bg-slate-900 px-6 py-3 border-b flex items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-600" />
              <span>พิมพ์ใบแจ้งหนี้เดบิตโน้ตเช็คคืน (DEBIT NOTE CHEQUE RETURN VOUCHER - ARM240P)</span>
            </DialogTitle>
          </DialogHeader>

          {/* Printable Document Area */}
          <div className="p-6 max-h-[75vh] overflow-y-auto">
            {voucherData && (
              <div
                id="arm240c-voucher-area"
                ref={voucherPrintRef}
                className="bg-white text-slate-900 p-8 rounded-lg shadow-md border border-slate-200 mx-auto max-w-[700px] text-xs font-sans"
              >
                {/* Header */}
                <div className="border-b-2 border-slate-800 pb-4 mb-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        บริษัท ระยองอีซูซุเซลส์ จำกัด
                      </h2>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        สำนักงานใหญ่: 469 ถนนสุขุมวิท ตำบลเนินพระ อำเภอเมืองระยอง จังหวัดระยอง 21000
                      </p>
                      <p className="text-[11px] text-slate-600">
                        เลขประจำตัวผู้เสียภาษี: 0215535000213
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="bg-slate-900 text-white font-mono font-bold text-xs px-2.5 py-1 rounded inline-block">
                        ARM240
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1 font-mono">
                        DOC 135 • ORIGIN
                      </p>
                    </div>
                  </div>

                  <div className="text-center mt-3 pt-2 border-t border-slate-200">
                    <h3 className="text-base font-bold tracking-wide">
                      ใบแจ้งหนี้เดบิตโน้ตเช็คคืน
                    </h3>
                    <p className="text-[11px] font-semibold text-slate-600">
                      DEBIT NOTE CHEQUE RETURN VOUCHER
                    </p>
                  </div>
                </div>

                {/* Voucher Meta Info */}
                <div className="grid grid-cols-2 gap-4 mb-4 bg-slate-50 p-3 rounded border border-slate-200">
                  <div className="space-y-1">
                    <div className="flex">
                      <span className="text-slate-500 w-24">รหัสลูกค้า:</span>
                      <span className="font-mono font-bold text-slate-900">{voucherData.customer_code}</span>
                    </div>
                    <div className="flex">
                      <span className="text-slate-500 w-24">ชื่อลูกค้า:</span>
                      <span className="font-bold text-slate-900">{voucherData.customer_name}</span>
                    </div>
                    {voucherData.customer_address1 && (
                      <div className="flex">
                        <span className="text-slate-500 w-24">ที่อยู่:</span>
                        <span className="text-[11px] text-slate-700">{voucherData.customer_address1}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 text-right">
                    <div className="flex justify-end gap-2">
                      <span className="text-slate-500">เลขที่ใบแจ้งหนี้เช็คคืน:</span>
                      <span className="font-mono font-bold text-blue-700">{voucherData.dn_no}</span>
                    </div>
                    <div className="flex justify-end gap-2">
                      <span className="text-slate-500">วันที่แจ้งหนี้:</span>
                      <span className="font-mono font-bold">{voucherData.return_date}</span>
                    </div>
                    <div className="flex justify-end gap-2">
                      <span className="text-slate-500">แผนก:</span>
                      <span>{voucherData.department_name || voucherData.department_code}</span>
                    </div>
                  </div>
                </div>

                {/* Cheque Detail Table */}
                <table className="w-full border-collapse border border-slate-300 text-xs mb-4">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className="border border-slate-300 p-2 text-center w-12 font-bold">ลำดับ</th>
                      <th className="border border-slate-300 p-2 text-left font-bold">รายการ / เลขที่เช็ค</th>
                      <th className="border border-slate-300 p-2 text-center w-28 font-bold">ธนาคาร</th>
                      <th className="border border-slate-300 p-2 text-center w-24 font-bold">วันครบกำหนด</th>
                      <th className="border border-slate-300 p-2 text-right w-32 font-bold">จำนวนเงิน (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 p-2 text-center font-mono">1</td>
                      <td className="border border-slate-300 p-2">
                        <div className="font-bold">ตั้งหนี้เช็คคืน เลขที่เช็ค: {voucherData.cheque_no}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          ประเภท: {voucherData.pay_in_type === "L" ? "ในเขต (Local)" : "ต่างจังหวัด (Country)"} • รหัสเอกสาร 135
                        </div>
                      </td>
                      <td className="border border-slate-300 p-2 text-center">
                        {voucherData.bank_name || voucherData.bank_code}
                      </td>
                      <td className="border border-slate-300 p-2 text-center font-mono">
                        {voucherData.cheque_due_date}
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-mono font-bold text-sm">
                        {formatCurrency(voucherData.amount)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td colSpan={4} className="border border-slate-300 p-2 text-right font-bold">
                        ยอดเงินรวมทั้งสิ้น (TOTAL AMOUNT):
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-mono font-bold text-base text-blue-700">
                        {formatCurrency(voucherData.amount)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Baht Text */}
                <div className="bg-slate-50 border border-slate-200 p-2 rounded text-xs mb-8 flex items-center justify-between">
                  <span className="font-medium text-slate-500">จำนวนเงินตัวอักษร:</span>
                  <span className="font-bold text-slate-800">
                    ({thaiBahtText(voucherData.amount)})
                  </span>
                </div>

                {/* Signature Blocks */}
                <div className="grid grid-cols-3 gap-6 pt-6 text-center text-[11px]">
                  <div>
                    <div className="border-b border-dotted border-slate-400 h-12 mb-1.5"></div>
                    <p className="font-medium text-slate-700">ผู้จัดทำเอกสาร</p>
                    <p className="text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                  </div>
                  <div>
                    <div className="border-b border-dotted border-slate-400 h-12 mb-1.5"></div>
                    <p className="font-medium text-slate-700">ผู้ตรวจสอบ</p>
                    <p className="text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                  </div>
                  <div>
                    <div className="border-b border-dotted border-slate-400 h-12 mb-1.5"></div>
                    <p className="font-medium text-slate-700">ผู้จัดการฝ่ายการเงิน</p>
                    <p className="text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="bg-white dark:bg-slate-900 px-6 py-3 border-t flex items-center justify-between sm:justify-between">
            <Button size="sm" variant="outline" onClick={() => setOpenVoucherModal(false)} className="text-xs">
              ปิดหน้าต่าง
            </Button>
            <Button
              size="sm"
              onClick={handlePrintVoucher}
              className="text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>สั่งพิมพ์เอกสาร</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
