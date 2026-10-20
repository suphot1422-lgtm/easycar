"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, ArrowRightLeft,
  ChevronLeft, ChevronRight, Eye, Printer, AlertCircle, CheckCircle2, Trash2,
  Edit, ArrowUpDown, FileSpreadsheet, Save, RotateCcw, X, Landmark, CreditCard,
  Building2, Check
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 15

function getTodayAS400Date(): string {
  const now = new Date()
  const d = String(now.getDate()).padStart(2, "0")
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const y = String(now.getFullYear()).slice(-2)
  return `${d}/${m}/${y}`
}

export interface InterTransferItem {
  status: string
  transfer_no: number
  transfer_date: string
  transfer_date_num?: number
  transfer_date_formatted?: string
  company_code?: string
  branch_code?: string
  from_bank: string
  to_bank: string
  amount: number
  cheque_no?: string
  narrative?: string
}

export interface GLEntry {
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  debit_credit: string
  amount: number
  narrative: string
}

export default function APM280CPage() {
  const router = useRouter()

  // ── Mode State ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [isEditing, setIsEditing] = useState(false)
  const [formTab, setFormTab] = useState<"summary" | "gl">("summary")
  const [saving, setSaving] = useState(false)

  // ── List View States ──
  const [transfers, setTransfers] = useState<InterTransferItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)
  const [selectedTransferNo, setSelectedTransferNo] = useState<number | null>(null)
  const [selectedTransfer, setSelectedTransfer] = useState<InterTransferItem | null>(null)

  // ── Lookups ──
  const [banks, setBanks] = useState<LookupItem[]>([])
  const [accounts, setAccounts] = useState<LookupItem[]>([])

  // ── F4 Lookup Modal ──
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])
  const [lookupTargetField, setLookupTargetField] = useState<"from" | "to" | "account">("from")
  const [targetGLIndex, setTargetGLIndex] = useState<number | null>(null)

  // ── Print Dialog ──
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  // ── Form State ──
  const [formData, setFormData] = useState({
    fiscal_year: 26,
    company_code: "99",
    company_name: "99 — บ.ระยองอีซูซุเซลส์ จก.",
    branch_code: "00",
    branch_name: "00 — สำนักงานใหญ่",
    transfer_no: 0,
    transfer_date: getTodayAS400Date(),
    from_bank: "",
    from_bank_name: "",
    to_bank: "",
    to_bank_name: "",
    amount: 0,
    cheque_no: "",
    cheque_date: getTodayAS400Date(),
    narrative: "",
    status: "A",
  })
  const [formGLEntries, setFormGLEntries] = useState<GLEntry[]>([])

  // ── Fetch Master Data & Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/lookups`)
      if (res.ok) {
        const d = await res.json()
        const bList = (d.banks || []).map((b: any) => ({
          code: b.code,
          name: b.name || b.code,
          extra: b.account_no || "",
        }))
        const aList = (d.accounts || []).map((a: any) => ({
          code: a.code,
          name: a.name || a.code,
        }))
        setBanks(bList)
        setAccounts(aList)
      }
    } catch (e) {
      console.error("fetchLookups error:", e)
    }
  }, [])

  const fetchTransfers = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm280c/transfers?page_size=1000`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการโอนเงินได้")
      const data = await res.json()
      setTransfers(data.items || [])
    } catch (err: any) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTransfers()
    fetchLookups()
  }, [fetchTransfers, fetchLookups])

  // ── Auto-fill bank names from lookups ──
  const getBankName = useCallback((code: string) => {
    const found = banks.find((b) => b.code.toUpperCase() === code.toUpperCase())
    return found ? `${found.code} — ${found.name}` : code
  }, [banks])

  // ── Open Add Mode ──
  const handleOpenAdd = () => {
    setIsEditing(false)
    const defaultDate = getTodayAS400Date()
    const defFrom = banks.length > 0 ? banks[0].code : "BBL"
    const defTo = banks.length > 1 ? banks[1].code : "KTB"

    setFormData({
      fiscal_year: 26,
      company_code: "99",
      company_name: "99 — บ.ระยองอีซูซุเซลส์ จก.",
      branch_code: "00",
      branch_name: "00 — สำนักงานใหญ่",
      transfer_no: 0,
      transfer_date: defaultDate,
      from_bank: defFrom,
      from_bank_name: getBankName(defFrom),
      to_bank: defTo,
      to_bank_name: getBankName(defTo),
      amount: 0,
      cheque_no: "",
      cheque_date: defaultDate,
      narrative: `โอนเงินระหว่างสมุด บัญชี ${defFrom} ไปยัง ${defTo}`,
      status: "A",
    })

    setFormGLEntries([
      {
        seq_no: 1,
        prefix_code: "0000",
        account_code: "0-2-01-00",
        account_name: `เงินฝากธนาคาร (${defTo})`,
        debit_credit: "D",
        amount: 0,
        narrative: `รับโอนเข้า ${defTo}`,
      },
      {
        seq_no: 2,
        prefix_code: "0000",
        account_code: "0-2-02-00",
        account_name: `เงินฝากธนาคาร (${defFrom})`,
        debit_credit: "C",
        amount: 0,
        narrative: `โอนออกจาก ${defFrom}`,
      },
    ])
    setFormTab("summary")
    setViewMode("form")
  }

  // ── Open Edit/View Mode ──
  const handleOpenEdit = async (item: InterTransferItem) => {
    setSelectedTransferNo(item.transfer_no)
    setSelectedTransfer(item)
    setIsEditing(true)
    setFormTab("summary")

    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm280c/transfers/${item.transfer_no}`)
      if (res.ok) {
        const d = await res.json()
        const h = d.header || {}
        const entries: GLEntry[] = (d.gl_entries || []).map((g: any, idx: number) => ({
          seq_no: g.seq_no || idx + 1,
          prefix_code: g.prefix_code || "0000",
          account_code: g.account_code || "",
          account_name: g.account_name || "",
          debit_credit: (g.debit_credit || "D").toUpperCase(),
          amount: Number(g.amount) || 0,
          narrative: g.narrative || "",
        }))

        setFormData({
          fiscal_year: 26,
          company_code: h.company_code || "99",
          company_name: "99 — บ.ระยองอีซูซุเซลส์ จก.",
          branch_code: h.branch_code || "00",
          branch_name: "00 — สำนักงานใหญ่",
          transfer_no: item.transfer_no,
          transfer_date: h.transfer_date || h.transfer_date_formatted || item.transfer_date,
          from_bank: h.from_bank || item.from_bank,
          from_bank_name: getBankName(h.from_bank || item.from_bank),
          to_bank: h.to_bank || item.to_bank,
          to_bank_name: getBankName(h.to_bank || item.to_bank),
          amount: Number(h.amount || item.amount) || 0,
          cheque_no: h.cheque_no || item.cheque_no || "",
          cheque_date: h.transfer_date || item.transfer_date,
          narrative: h.narrative || item.narrative || "",
          status: h.status || item.status || "A",
        })

        if (entries.length > 0) {
          setFormGLEntries(entries)
        } else {
          setFormGLEntries([
            {
              seq_no: 1,
              prefix_code: "0000",
              account_code: "0-2-01-00",
              account_name: `เงินฝากธนาคาร (${item.to_bank})`,
              debit_credit: "D",
              amount: Number(item.amount) || 0,
              narrative: `รับโอนเข้า ${item.to_bank}`,
            },
            {
              seq_no: 2,
              prefix_code: "0000",
              account_code: "0-2-02-00",
              account_name: `เงินฝากธนาคาร (${item.from_bank})`,
              debit_credit: "C",
              amount: Number(item.amount) || 0,
              narrative: `โอนออกจาก ${item.from_bank}`,
            },
          ])
        }
        setViewMode("form")
      } else {
        alert("ไม่พบรายละเอียดใบโอนเงิน")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการโหลดรายละเอียด")
    }
  }

  // ── Auto-update GL amounts when amount changes ──
  const handleAmountChange = (amt: number) => {
    setFormData((prev) => ({ ...prev, amount: amt }))
    setFormGLEntries((prev) => {
      const next = [...prev]
      if (next.length >= 2) {
        next[0].amount = amt
        next[1].amount = amt
      }
      return next
    })
  }

  // ── Open F4 Lookups ──
  const openLookup = (
    type: "bank" | "account",
    targetField: "from" | "to" | "account",
    glIndex: number | null = null
  ) => {
    setTargetGLIndex(glIndex)
    setLookupTargetField(targetField)

    if (type === "bank") {
      setLookupTitle("ค้นหารหัสธนาคาร (F4 Lookups - SFLBNK)")
      setLookupItems(banks)
    } else if (type === "account") {
      setLookupTitle("ค้นหาผังบัญชีแยกประเภท (F4 Lookups - SFLACC)")
      setLookupItems(accounts)
    }
    setLookupOpen(true)
  }

  const handleSelectLookup = (item: LookupItem) => {
    if (lookupTargetField === "from") {
      setFormData((prev) => ({
        ...prev,
        from_bank: item.code,
        from_bank_name: `${item.code} — ${item.name}`,
        narrative: `โอนเงินระหว่างสมุด บัญชี ${item.code} ไปยัง ${prev.to_bank}`,
      }))
      setFormGLEntries((prev) => {
        const next = [...prev]
        if (next[1]) {
          next[1].account_name = `เงินฝากธนาคาร (${item.name || item.code})`
          next[1].narrative = `โอนออกจาก ${item.code}`
        }
        return next
      })
    } else if (lookupTargetField === "to") {
      setFormData((prev) => ({
        ...prev,
        to_bank: item.code,
        to_bank_name: `${item.code} — ${item.name}`,
        narrative: `โอนเงินระหว่างสมุด บัญชี ${prev.from_bank} ไปยัง ${item.code}`,
      }))
      setFormGLEntries((prev) => {
        const next = [...prev]
        if (next[0]) {
          next[0].account_name = `เงินฝากธนาคาร (${item.name || item.code})`
          next[0].narrative = `รับโอนเข้า ${item.code}`
        }
        return next
      })
    } else if (lookupTargetField === "account" && targetGLIndex !== null) {
      setFormGLEntries((prev) => {
        const next = [...prev]
        if (next[targetGLIndex]) {
          next[targetGLIndex].account_code = item.code
          next[targetGLIndex].account_name = item.name
        }
        return next
      })
    }
  }

  // ── GL Row management ──
  const handleAddGLRow = () => {
    setFormGLEntries((prev) => [
      ...prev,
      {
        seq_no: prev.length + 1,
        prefix_code: "0000",
        account_code: "",
        account_name: "",
        debit_credit: "D",
        amount: 0,
        narrative: formData.narrative || "",
      },
    ])
  }

  const handleRemoveGLRow = (index: number) => {
    if (formGLEntries.length <= 2) {
      alert("รายการบัญชีแยกประเภทต้องมีอย่างน้อย 2 รายการ (เดบิต/เครดิต)")
      return
    }
    setFormGLEntries((prev) => prev.filter((_, idx) => idx !== index))
  }

  // ── Save Transfer ──
  const handleSaveTransfer = async () => {
    if (!formData.from_bank.trim()) {
      alert("กรุณาระบุธนาคารต้นทาง")
      return
    }
    if (!formData.to_bank.trim()) {
      alert("กรุณาระบุธนาคารปลายทาง")
      return
    }
    if (formData.from_bank.toUpperCase() === formData.to_bank.toUpperCase()) {
      alert("ธนาคารต้นทางและปลายทางต้องไม่เป็นธนาคารเดียวกัน")
      return
    }
    if (formData.amount <= 0) {
      alert("กรุณาระบุจำนวนเงินที่ต้องการโอน")
      return
    }

    const totDr = formGLEntries
      .filter((g) => g.debit_credit === "D")
      .reduce((s, g) => s + (Number(g.amount) || 0), 0)
    const totCr = formGLEntries
      .filter((g) => g.debit_credit === "C")
      .reduce((s, g) => s + (Number(g.amount) || 0), 0)

    if (Math.abs(totDr - totCr) > 0.01) {
      alert(`การลงบัญชี GL ไม่สมดุล! ยอดเดบิต (${formatCurrency(totDr)}) ไม่เท่ากับ ยอดเครดิต (${formatCurrency(totCr)})`)
      return
    }

    try {
      setSaving(true)
      const payload = {
        fiscal_year: 26,
        company_code: "99",
        branch_code: "00",
        transfer_no: isEditing ? formData.transfer_no : undefined,
        transfer_date: formData.transfer_date,
        from_bank: formData.from_bank,
        to_bank: formData.to_bank,
        amount: formData.amount,
        cheque_no: formData.cheque_no,
        narrative: formData.narrative,
        gl_entries: formGLEntries,
      }

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm280c/transfers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "เกิดข้อผิดพลาดในการบันทึก")

      alert(data.message || "บันทึกการโอนเงินเรียบร้อยแล้ว")
      setViewMode("list")
      fetchTransfers()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  // ── Cancel/Delete Transfer ──
  const handleCancelTransfer = async () => {
    if (!formData.transfer_no) return
    if (!confirm(`คุณต้องการยกเลิกใบสำคัญโอนเงินเลขที่ ${formData.transfer_no} หรือไม่?`)) return

    try {
      setSaving(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm280c/transfers/${formData.transfer_no}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.detail || "ไม่สามารถยกเลิกเอกสารได้")
      }
      alert("ยกเลิกเอกสารการโอนเงินเรียบร้อยแล้ว")
      setViewMode("list")
      fetchTransfers()
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    } finally {
      setSaving(false)
    }
  }

  // ── Open Print Voucher ──
  const handleOpenPrint = (transferNo: number) => {
    const item = transfers.find((t) => t.transfer_no === transferNo) || selectedTransfer
    const net = item ? item.amount : formData.amount
    const fromB = item ? item.from_bank : formData.from_bank
    const toB = item ? item.to_bank : formData.to_bank
    const dDate = item ? (item.transfer_date || item.transfer_date_formatted || getTodayAS400Date()) : formData.transfer_date
    const chq = item ? item.cheque_no : formData.cheque_no
    const narr = item ? item.narrative : formData.narrative

    const entries = formGLEntries.length > 0 ? formGLEntries : [
      {
        seq_no: 1,
        prefix_code: "0000",
        account_code: "0-2-01-00",
        account_name: `เงินฝากธนาคาร (${toB})`,
        debit_credit: "D",
        amount: net,
        narrative: `รับโอนเข้า ${toB}`,
      },
      {
        seq_no: 2,
        prefix_code: "0000",
        account_code: "0-2-02-00",
        account_name: `เงินฝากธนาคาร (${fromB})`,
        debit_credit: "C",
        amount: net,
        narrative: `โอนออกจาก ${fromB}`,
      },
    ]

    const printObj: VoucherPrintData = {
      voucher_title: "ใบสำคัญการโอนเงินระหว่างสมุด (Bank Transfer Voucher)",
      doc_no: transferNo,
      doc_date: dDate,
      ref_doc_no: chq ? `เช็คเลขที่ ${chq}` : "-",
      payment_method: `โอนเงินระหว่างธนาคาร (${fromB} -> ${toB})`,
      payee_name: `ธนาคาร ${toB} (รับโอนเงิน)`,
      gl_entries: entries.map((g) => ({
        seq_no: g.seq_no,
        account_code: g.account_code,
        account_name: g.account_name,
        debit_credit: g.debit_credit,
        amount: g.amount,
        narrative: g.narrative,
      })),
      total_gross: net,
      net_amount: net,
      narrative: narr || `โอนเงินจาก ${fromB} ไป ${toB}`,
    }
    setPrintData(printObj)
    setPrintOpen(true)
  }

  // ── Keyboard Shortcuts (AS/400 Standards) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lookupOpen || printOpen) return

      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") {
          handleOpenAdd()
        } else {
          handleSaveTransfer()
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") {
          setViewMode("list")
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") {
          if (selectedTransfer) {
            handleOpenEdit(selectedTransfer)
          }
        } else {
          // Revert form
          if (isEditing && selectedTransfer) {
            handleOpenEdit(selectedTransfer)
          } else {
            handleOpenAdd()
          }
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (viewMode === "list") {
          if (selectedTransferNo) {
            handleOpenPrint(selectedTransferNo)
          }
        } else {
          handleOpenPrint(formData.transfer_no || 0)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "list") {
          fetchTransfers()
        } else {
          setFormTab((prev) => (prev === "summary" ? "gl" : "summary"))
        }
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        if (viewMode === "form") {
          handleSaveTransfer()
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    viewMode, lookupOpen, printOpen, selectedTransfer, selectedTransferNo,
    formData, formGLEntries, isEditing, router, fetchTransfers
  ])

  // ── Filtered & Paginated List ──
  const filteredTransfers = useMemo(() => {
    let result = [...transfers]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (t) =>
          t.transfer_no.toString().includes(q) ||
          t.from_bank?.toLowerCase().includes(q) ||
          t.to_bank?.toLowerCase().includes(q) ||
          t.narrative?.toLowerCase().includes(q) ||
          t.cheque_no?.toLowerCase().includes(q)
      )
    }
    return result.sort((a, b) => as400SortCompare(String(b.transfer_no), String(a.transfer_no)))
  }, [transfers, searchQuery])

  const totalPages = Math.ceil(filteredTransfers.length / PAGE_SIZE) || 1
  const paginatedTransfers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredTransfers.slice(start, start + PAGE_SIZE)
  }, [filteredTransfers, page])

  const totalSumAmount = useMemo(() => {
    return filteredTransfers.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
  }, [filteredTransfers])

  // ── GL Totals ──
  const totalDr = useMemo(
    () =>
      formGLEntries
        .filter((g) => g.debit_credit === "D")
        .reduce((sum, g) => sum + (Number(g.amount) || 0), 0),
    [formGLEntries]
  )
  const totalCr = useMemo(
    () =>
      formGLEntries
        .filter((g) => g.debit_credit === "C")
        .reduce((sum, g) => sum + (Number(g.amount) || 0), 0),
    [formGLEntries]
  )
  const isGLBalanced = Math.abs(totalDr - totalCr) < 0.01

  // ── Export to Excel ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "APM280C",
      reportTitle: "รายงานการโอนเงินระหว่างสมุด (Online Process Payment Transfer Between Books)",
      params: {
        "วันที่": getTodayAS400Date(),
        "ผู้ใช้งาน": "OPERATOR",
      },
      headers: [
        "#", "สถานะ", "เลขที่ใบโอน", "วันที่โอน",
        "ธนาคารต้นทาง", "ธนาคารปลายทาง", "เช็คเลขที่",
        "คำอธิบายรายการ", "จำนวนเงิน (บาท)"
      ],
      rows: filteredTransfers.map((t, idx) => [
        idx + 1,
        t.status === "I" ? "ยกเลิก" : "ปกติ",
        t.transfer_no,
        t.transfer_date || t.transfer_date_formatted || "-",
        t.from_bank,
        t.to_bank,
        t.cheque_no || "-",
        t.narrative || "-",
        t.amount
      ])
    })
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* ──────────────────────────────────────────────────────────── */}
      {/* VIEW MODE: LIST TABLE                                        */}
      {/* ──────────────────────────────────────────────────────────── */}
      {viewMode === "list" ? (
        <>
          {/* Header Bar (shrink-0) */}
          <div className="shrink-0 border-b bg-card px-3 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 px-2 py-0.5 rounded text-xs">
                APM280C
              </span>
              <h1 className="text-sm font-bold text-foreground">
                จัดทำการโอนเงินระหว่างสมุด (Online Process Payment Transfer Between Books)
              </h1>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                onClick={handleOpenAdd}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-7 px-2.5 flex items-center gap-1 shadow-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>จัดทำรายการโอน (F1)</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleExportExcel}
                className="h-7 px-2 text-xs"
                title="ส่งออก Excel"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 mr-1" />
                <span>Excel</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={fetchTransfers}
                disabled={loading}
                className="h-7 px-2 text-xs"
                title="รีเฟรชข้อมูล (F12)"
              >
                <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
                <span>รีเฟรช (F12)</span>
              </Button>
            </div>
          </div>

          {/* Filter Bar (shrink-0) */}
          <div className="shrink-0 border-b bg-muted/20 px-3 py-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative w-full">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="ค้นหาเลขที่ใบโอน, ธนาคาร, เช็ค, คำอธิบาย..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  className="pl-8 h-7 text-xs bg-background"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span>
                พบ: <strong className="text-foreground font-mono">{filteredTransfers.length}</strong> รายการ
              </span>
              <span>·</span>
              <span>
                ยอดเงินรวม: <strong className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">{formatCurrency(totalSumAmount)}</strong> บาท
              </span>
            </div>
          </div>

          {/* Main Table Container (flex-1 min-h-0 overflow-auto) */}
          <div className="flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-[11px] font-mono">เลขที่ใบโอน</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">วันที่โอน</TableHead>
                  <TableHead className="w-36 font-semibold text-[11px]">ธนาคารต้นทาง (ถอน)</TableHead>
                  <TableHead className="w-36 font-semibold text-[11px]">ธนาคารปลายทาง (เข้า)</TableHead>
                  <TableHead className="w-28 font-semibold text-[11px] font-mono">เช็คเลขที่</TableHead>
                  <TableHead className="min-w-[200px] font-semibold text-[11px]">คำอธิบายรายการ</TableHead>
                  <TableHead className="w-32 text-right font-semibold text-[11px] font-mono">จำนวนเงิน</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-64 text-center text-xs text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                        <span>กำลังโหลดข้อมูลการโอนเงินระหว่างสมุด...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedTransfers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-64 text-center text-xs text-muted-foreground">
                      ไม่พบรายการโอนเงินระหว่างสมุดตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedTransfers.map((t, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const isSelected = selectedTransferNo === t.transfer_no
                    return (
                      <TableRow
                        key={`transfer-${t.transfer_no}-${idx}`}
                        onClick={() => {
                          setSelectedTransferNo(t.transfer_no)
                          setSelectedTransfer(t)
                        }}
                        onDoubleClick={() => handleOpenEdit(t)}
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                          isSelected
                            ? "bg-blue-500/10 hover:bg-blue-500/15 font-medium"
                            : "hover:bg-muted/40",
                          idx % 2 === 1 && !isSelected && "bg-muted/15"
                        )}
                        title="ดับเบิลคลิกเพื่อดูรายละเอียด / แก้ไขเอกสาร (F5)"
                      >
                        <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                          {isSelected ? (
                            <span className="text-blue-600 font-bold">►</span>
                          ) : (
                            globalIdx + 1
                          )}
                        </TableCell>

                        {/* Status (Rule 39: Col #2 right after #) */}
                        <TableCell className="text-center py-1">
                          {t.status === "I" ? (
                            <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยกเลิก
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ปกติ
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-center font-mono font-bold text-blue-600 hover:underline py-1">
                          {t.transfer_no}
                        </TableCell>

                        <TableCell className="text-center font-mono py-1">
                          {t.transfer_date || t.transfer_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="py-1 font-medium text-foreground">
                          {t.from_bank}
                        </TableCell>

                        <TableCell className="py-1 font-medium text-foreground">
                          {t.to_bank}
                        </TableCell>

                        <TableCell className="py-1 font-mono text-muted-foreground">
                          {t.cheque_no || "-"}
                        </TableCell>

                        <TableCell className="py-1 text-muted-foreground truncate max-w-xs">
                          {t.narrative || "-"}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-foreground py-1">
                          {formatCurrency(t.amount)}
                        </TableCell>

                        <TableCell className="text-center py-1">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenPrint(t.transfer_no)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-blue-600"
                              title="พิมพ์ใบสำคัญ (F8)"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenEdit(t)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-amber-600"
                              title="ดูรายละเอียด/แก้ไข (F5)"
                            >
                              <Edit className="w-3.5 h-3.5" />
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

          {/* Pinned 2-Row Footer (shrink-0) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Row 1: Pagination info & buttons */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{filteredTransfers.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
                  {totalSumAmount > 0 && (
                    <span className="ml-2 text-slate-500 font-mono">
                      · ยอดเงินโอนรวมทั้งสิ้น <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalSumAmount)}</strong> บาท
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-mono">
                  หน้า {page} / {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Row 2: AS/400 Action buttons */}
            <div className="flex items-center gap-2 p-2 px-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenAdd}
                className="h-7 text-xs bg-card"
              >
                <Plus className="h-3.5 w-3.5 mr-1 text-blue-600" />
                จัดทำรายการโอน (F1)
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedTransfer}
                onClick={() => selectedTransfer && handleOpenEdit(selectedTransfer)}
                className="h-7 text-xs bg-card"
              >
                <Edit className="h-3.5 w-3.5 mr-1 text-amber-600" />
                แก้ไข/ดูรายละเอียด (F5)
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedTransferNo}
                onClick={() => selectedTransferNo && handleOpenPrint(selectedTransferNo)}
                className="h-7 text-xs bg-card"
              >
                <Printer className="h-3.5 w-3.5 mr-1 text-blue-600" />
                พิมพ์ใบสำคัญ (F8)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchTransfers}
                className="h-7 text-xs bg-card"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1 text-slate-600" />
                รีเฟรช (F12)
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/disbursement")}
                className="h-7 text-xs ml-auto text-rose-700 hover:bg-rose-50 border-rose-200"
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </>
      ) : (
        /* ──────────────────────────────────────────────────────────── */
        /* VIEW MODE: MASTER-DETAIL FORM                                */
        /* ──────────────────────────────────────────────────────────── */
        <>
          {/* Header Bar (shrink-0) */}
          <div className="shrink-0 border-b bg-card px-3 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 px-2 py-0.5 rounded text-xs">
                APM280C
              </span>
              <h1 className="text-sm font-bold text-foreground">
                {isEditing ? `ดูรายละเอียด / แก้ไขใบสำคัญโอนเงิน (Voucher #${formData.transfer_no})` : "จัดทำการโอนเงินระหว่างสมุด (Online Process Payment Transfer)"}
              </h1>
              <Badge variant="outline" className={cn(
                "ml-2 text-[11px] px-2 py-0.5",
                isEditing ? "bg-amber-50 text-amber-700 border-amber-300" : "bg-blue-50 text-blue-700 border-blue-300"
              )}>
                {isEditing ? "โหมดแก้ไข / ตรวจสอบ" : "โหมดเพิ่มเอกสารใหม่"}
              </Badge>
            </div>

            <div className="flex items-center gap-2">
              {formData.status === "I" ? (
                <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                  ยกเลิก
                </Badge>
              ) : (
                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                  ปกติ
                </Badge>
              )}
            </div>
          </div>

          {/* Section 1: Header Form Card (shrink-0) */}
          <div className="shrink-0 bg-card rounded-lg border border-border p-3 m-3 mb-2 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              {/* Company */}
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">บริษัท</label>
                <Input
                  disabled
                  value={formData.company_name}
                  className="h-7 text-xs bg-muted/30 font-medium cursor-not-allowed"
                />
              </div>

              {/* Branch */}
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">สาขา</label>
                <Input
                  disabled
                  value={formData.branch_name}
                  className="h-7 text-xs bg-muted/30 font-medium cursor-not-allowed"
                />
              </div>

              {/* Transfer No */}
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">เลขที่ใบโอนเงิน</label>
                <Input
                  disabled
                  value={isEditing ? formData.transfer_no : "(สร้างอัตโนมัติเมื่อบันทึก)"}
                  className={cn(
                    "h-7 text-xs font-mono font-bold",
                    isEditing
                      ? "text-red-700 dark:text-red-400 bg-rose-50/30 border-rose-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      : "text-muted-foreground bg-muted/30"
                  )}
                />
              </div>

              {/* Transfer Date */}
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">วันที่โอนเงิน</label>
                <AS400DatePicker
                  value={formData.transfer_date}
                  onChange={(d) => setFormData((prev) => ({ ...prev, transfer_date: d }))}
                />
              </div>

              {/* From Bank */}
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">ธนาคารต้นทาง (ถอนออก)</label>
                <div className="flex items-center gap-1">
                  <Input
                    value={formData.from_bank}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormData((prev) => ({
                        ...prev,
                        from_bank: val,
                        from_bank_name: getBankName(val),
                      }))
                    }}
                    maxLength={10}
                    className="h-7 text-xs font-mono uppercase bg-background"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openLookup("bank", "from")}
                    className="h-7 px-2 text-xs bg-muted/20 shrink-0"
                    title="ค้นหาธนาคาร (F4)"
                  >
                    F4
                  </Button>
                </div>
                {formData.from_bank_name && (
                  <span className="text-[11px] text-muted-foreground block truncate mt-0.5">
                    {formData.from_bank_name}
                  </span>
                )}
              </div>

              {/* To Bank */}
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">ธนาคารปลายทาง (รับโอน)</label>
                <div className="flex items-center gap-1">
                  <Input
                    value={formData.to_bank}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormData((prev) => ({
                        ...prev,
                        to_bank: val,
                        to_bank_name: getBankName(val),
                      }))
                    }}
                    maxLength={10}
                    className="h-7 text-xs font-mono uppercase bg-background"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openLookup("bank", "to")}
                    className="h-7 px-2 text-xs bg-muted/20 shrink-0"
                    title="ค้นหาธนาคาร (F4)"
                  >
                    F4
                  </Button>
                </div>
                {formData.to_bank_name && (
                  <span className="text-[11px] text-muted-foreground block truncate mt-0.5">
                    {formData.to_bank_name}
                  </span>
                )}
              </div>

              {/* Cheque No */}
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">เช็คเลขที่</label>
                <Input
                  value={formData.cheque_no}
                  onChange={(e) => setFormData((prev) => ({ ...prev, cheque_no: e.target.value }))}
                  maxLength={10}
                  className="h-7 text-xs font-mono bg-background"
                />
              </div>

              {/* Amount */}
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">จำนวนเงินโอน (บาท)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => handleAmountChange(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => e.target.select()}
                  className="h-7 text-xs font-mono font-bold text-right bg-background text-emerald-700 dark:text-emerald-400"
                />
                {formData.amount > 0 && (
                  <span className="text-[11px] text-emerald-600 block truncate mt-0.5 font-medium">
                    ({thaiBahtText(formData.amount)})
                  </span>
                )}
              </div>

              {/* Narrative */}
              <div className="md:col-span-4">
                <label className="block text-muted-foreground mb-1 font-medium">คำอธิบายรายการ (G/L Narrative)</label>
                <Input
                  value={formData.narrative}
                  onChange={(e) => setFormData((prev) => ({ ...prev, narrative: e.target.value }))}
                  maxLength={60}
                  className="h-7 text-xs bg-background"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Tabbed Detail Card (flex-1 min-h-0 overflow-hidden flex flex-col) */}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col bg-card rounded-lg border border-border mx-3 mb-2 shadow-xs">
            {/* Tab Navigation */}
            <div className="shrink-0 flex items-center border-b bg-muted/10 px-3 pt-2 gap-2">
              <button
                type="button"
                onClick={() => setFormTab("summary")}
                className={cn(
                  "px-3 py-1.5 font-medium text-xs border-b-2 transition-colors",
                  formTab === "summary"
                    ? "border-blue-600 text-blue-600 font-bold"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                1. สรุปข้อมูลการโอนเงิน (Transfer Summary & Validation)
              </button>
              <button
                type="button"
                onClick={() => setFormTab("gl")}
                className={cn(
                  "px-3 py-1.5 font-medium text-xs border-b-2 transition-colors flex items-center gap-1.5",
                  formTab === "gl"
                    ? "border-blue-600 text-blue-600 font-bold"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <span>2. บันทึกบัญชีแยกประเภท (GL Distribution — SCRDA02 / SCRN05 / SCRN06)</span>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px] px-1.5 py-0",
                    isGLBalanced
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                      : "bg-rose-50 text-rose-700 border-rose-300"
                  )}
                >
                  {isGLBalanced ? "สมดุล" : "ไม่สมดุล"} ({formGLEntries.length})
                </Badge>
              </button>
            </div>

            {/* Tab 1: Summary */}
            {formTab === "summary" ? (
              <div className="flex-1 min-h-0 overflow-auto p-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* From Bank Card */}
                  <div className="border border-border/80 rounded-lg p-3 bg-muted/10 space-y-2">
                    <div className="flex items-center gap-2 text-rose-600 font-semibold border-b pb-1.5">
                      <Landmark className="h-4 w-4" />
                      <span>ธนาคารต้นทาง (ถอนเงินออก — เครดิต)</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                      <span className="text-muted-foreground">รหัสธนาคาร:</span>
                      <span className="col-span-2 font-mono font-bold text-foreground">{formData.from_bank || "-"}</span>

                      <span className="text-muted-foreground">ชื่อธนาคาร:</span>
                      <span className="col-span-2 font-medium text-foreground">{formData.from_bank_name || "-"}</span>

                      <span className="text-muted-foreground">เช็คเลขที่:</span>
                      <span className="col-span-2 font-mono text-foreground">{formData.cheque_no || "-"}</span>

                      <span className="text-muted-foreground">ยอดเงินถอน:</span>
                      <span className="col-span-2 font-mono font-bold text-rose-600">{formatCurrency(formData.amount)} บาท</span>
                    </div>
                  </div>

                  {/* To Bank Card */}
                  <div className="border border-border/80 rounded-lg p-3 bg-muted/10 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-600 font-semibold border-b pb-1.5">
                      <Landmark className="h-4 w-4" />
                      <span>ธนาคารปลายทาง (รับโอนเงิน — เดบิต)</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                      <span className="text-muted-foreground">รหัสธนาคาร:</span>
                      <span className="col-span-2 font-mono font-bold text-foreground">{formData.to_bank || "-"}</span>

                      <span className="text-muted-foreground">ชื่อธนาคาร:</span>
                      <span className="col-span-2 font-medium text-foreground">{formData.to_bank_name || "-"}</span>

                      <span className="text-muted-foreground">วันที่บันทึก:</span>
                      <span className="col-span-2 font-mono text-foreground">{formData.transfer_date}</span>

                      <span className="text-muted-foreground">ยอดเงินเข้า:</span>
                      <span className="col-span-2 font-mono font-bold text-emerald-600">{formatCurrency(formData.amount)} บาท</span>
                    </div>
                  </div>
                </div>

                {/* Validation & Verification Checklist */}
                <div className="border border-border rounded-lg p-3 bg-card space-y-2">
                  <h3 className="font-bold text-xs text-foreground flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-blue-600" />
                    <span>การตรวจสอบเงื่อนไขทางบัญชี (Accounting Validation Check)</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="flex items-center gap-2 p-2 rounded bg-muted/20 border border-border/40">
                      <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", formData.from_bank && formData.to_bank && formData.from_bank !== formData.to_bank ? "bg-emerald-500" : "bg-rose-500")} />
                      <span>ธนาคารต้นทางและปลายทางถูกต้อง ({formData.from_bank} → {formData.to_bank})</span>
                    </div>
                    <div className="flex items-center gap-2 p-2 rounded bg-muted/20 border border-border/40">
                      <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", formData.amount > 0 ? "bg-emerald-500" : "bg-rose-500")} />
                      <span>จำนวนเงินโอนมากกว่า 0 บาท ({formatCurrency(formData.amount)} บาท)</span>
                    </div>
                    <div className="flex items-center gap-2 p-2 rounded bg-muted/20 border border-border/40">
                      <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", isGLBalanced ? "bg-emerald-500" : "bg-rose-500")} />
                      <span>ยอดเดบิตและเครดิตในบัญชี GL สมดุลกัน (ผลต่าง {formatCurrency(Math.abs(totalDr - totalCr))} บาท)</span>
                    </div>
                    <div className="flex items-center gap-2 p-2 rounded bg-muted/20 border border-border/40">
                      <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", formData.transfer_date ? "bg-emerald-500" : "bg-rose-500")} />
                      <span>ระบุวันที่โอนเงินตามงวดบัญชี ({formData.transfer_date})</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Tab 2: GL Distribution Table (Internal Table Scroll) */
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner">
                  <Table>
                    <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
                      <TableRow className="h-7 hover:bg-transparent">
                        <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
                        <TableHead className="w-20 font-mono text-[11px]">Prefix</TableHead>
                        <TableHead className="w-32 font-mono text-[11px]">รหัสผังบัญชี</TableHead>
                        <TableHead className="min-w-[180px] text-[11px]">ชื่อบัญชี</TableHead>
                        <TableHead className="w-16 text-center text-[11px]">D/C</TableHead>
                        <TableHead className="w-28 text-right font-mono text-[11px]">เดบิต (Debit)</TableHead>
                        <TableHead className="w-28 text-right font-mono text-[11px]">เครดิต (Credit)</TableHead>
                        <TableHead className="min-w-[160px] text-[11px]">คำอธิบายรายการ</TableHead>
                        <TableHead className="w-12 text-center text-[11px]">ลบ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {formGLEntries.map((gl, idx) => (
                        <TableRow key={`gl-row-${idx}`} className="h-8 hover:bg-muted/30">
                          <TableCell className="text-center font-mono text-muted-foreground text-[10px]">
                            {idx + 1}
                          </TableCell>
                          <TableCell>
                            <Input
                              value={gl.prefix_code}
                              onChange={(e) => {
                                const val = e.target.value
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].prefix_code = val
                                  return next
                                })
                              }}
                              maxLength={6}
                              className="h-6 text-xs font-mono bg-background"
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Input
                                value={gl.account_code}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setFormGLEntries((prev) => {
                                    const next = [...prev]
                                    next[idx].account_code = val
                                    return next
                                  })
                                }}
                                maxLength={10}
                                className="h-6 text-xs font-mono bg-background"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openLookup("account", "account", idx)}
                                className="h-6 px-1.5 text-[10px] bg-muted/20"
                                title="ค้นหาผังบัญชี (F4)"
                              >
                                F4
                              </Button>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Input
                              value={gl.account_name}
                              onChange={(e) => {
                                const val = e.target.value
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].account_name = val
                                  return next
                                })
                              }}
                              className="h-6 text-xs bg-background"
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <select
                              value={gl.debit_credit}
                              onChange={(e) => {
                                const val = e.target.value
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].debit_credit = val
                                  return next
                                })
                              }}
                              className="h-6 px-1 text-xs border rounded bg-background font-mono font-bold"
                            >
                              <option value="D">D</option>
                              <option value="C">C</option>
                            </select>
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              step="0.01"
                              disabled={gl.debit_credit !== "D"}
                              value={gl.debit_credit === "D" ? gl.amount : 0}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].amount = val
                                  return next
                                })
                              }}
                              onFocus={(e) => e.target.select()}
                              className={cn(
                                "h-6 text-xs font-mono text-right",
                                gl.debit_credit === "D"
                                  ? "bg-background text-foreground font-bold"
                                  : "bg-muted/30 text-muted-foreground cursor-not-allowed"
                              )}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              step="0.01"
                              disabled={gl.debit_credit !== "C"}
                              value={gl.debit_credit === "C" ? gl.amount : 0}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].amount = val
                                  return next
                                })
                              }}
                              onFocus={(e) => e.target.select()}
                              className={cn(
                                "h-6 text-xs font-mono text-right",
                                gl.debit_credit === "C"
                                  ? "bg-background text-foreground font-bold"
                                  : "bg-muted/30 text-muted-foreground cursor-not-allowed"
                              )}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              value={gl.narrative}
                              onChange={(e) => {
                                const val = e.target.value
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].narrative = val
                                  return next
                                })
                              }}
                              className="h-6 text-xs bg-background"
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveGLRow(idx)}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-rose-600"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* GL Summary Bar (shrink-0) */}
                <div className="shrink-0 border-t p-2 px-3 bg-muted/20 flex items-center justify-between text-xs">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddGLRow}
                    className="h-7 text-xs bg-card"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1 text-blue-600" />
                    เพิ่มรายการบัญชี
                  </Button>

                  <div className="flex items-center gap-4">
                    <span>
                      รวมเดบิต: <strong className="text-emerald-700 dark:text-emerald-400 font-mono">{formatCurrency(totalDr)}</strong>
                    </span>
                    <span>
                      รวมเครดิต: <strong className="text-rose-700 dark:text-rose-400 font-mono">{formatCurrency(totalCr)}</strong>
                    </span>
                    <span>
                      ผลต่าง: <strong className={cn("font-mono font-bold", isGLBalanced ? "text-emerald-600" : "text-rose-600")}>
                        {formatCurrency(Math.abs(totalDr - totalCr))}
                      </strong>
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[11px] px-2 py-0.5",
                        isGLBalanced
                          ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                          : "bg-rose-50 text-rose-700 border-rose-300"
                      )}
                    >
                      {isGLBalanced ? "สมดุลแล้ว" : "ยังไม่สมดุล"}
                    </Badge>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Pinned Bottom Action Bar (shrink-0) */}
          <div className="shrink-0 border-t bg-muted/5 p-2 px-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleSaveTransfer}
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs h-7 px-3 flex items-center gap-1 shadow-xs"
              >
                <Save className="h-3.5 w-3.5" />
                <span>บันทึกข้อมูล (F1 / Enter)</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (isEditing && selectedTransfer) {
                    handleOpenEdit(selectedTransfer)
                  } else {
                    handleOpenAdd()
                  }
                }}
                disabled={saving}
                className="h-7 text-xs bg-card"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1 text-slate-600" />
                รีเซ็ต (F5)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenPrint(formData.transfer_no || 0)}
                className="h-7 text-xs bg-card"
              >
                <Printer className="h-3.5 w-3.5 mr-1 text-blue-600" />
                พิมพ์ใบสำคัญ (F8)
              </Button>
              {isEditing && formData.status === "A" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCancelTransfer}
                  disabled={saving}
                  className="h-7 text-xs text-rose-600 hover:bg-rose-50 border-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                  ยกเลิกใบโอนเงิน
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                disabled={saving}
                className="h-7 text-xs"
              >
                กลับหน้ารายการ (F12)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                disabled={saving}
                className="h-7 text-xs text-rose-700 hover:bg-rose-50 border-rose-200"
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </>
      )}

      {/* ──────────────────────────────────────────────────────────── */}
      {/* SEARCH LOOKUP DIALOG (F4)                                    */}
      {/* ──────────────────────────────────────────────────────────── */}
      <SearchLookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title={lookupTitle}
        items={lookupItems}
        onSelect={handleSelectLookup}
      />

      {/* ──────────────────────────────────────────────────────────── */}
      {/* PRINT VOUCHER DIALOG                                         */}
      {/* ──────────────────────────────────────────────────────────── */}
      <VoucherPrintDialog
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />
    </div>
  )
}
