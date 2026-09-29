"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, ArrowRightLeft,
  ChevronLeft, ChevronRight, Eye, Printer, AlertCircle, CheckCircle2, Trash2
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
import { cn, formatCurrency, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

interface InterTransferItem {
  transfer_no: number
  transfer_date: string
  transfer_date_num?: number
  transfer_date_formatted: string
  company_code?: string
  from_bank: string
  to_bank: string
  amount: number
  cheque_no?: string
  narrative?: string
  status?: string
}

interface GLEntry {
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

  const [transfers, setTransfers] = useState<InterTransferItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // Lookups
  const [banks, setBanks] = useState<LookupItem[]>([])
  const [accounts, setAccounts] = useState<LookupItem[]>([])

  // F4 Lookup Modal
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])
  const [lookupTargetField, setLookupTargetField] = useState<string>("")
  const [targetGLIndex, setTargetGLIndex] = useState<number | null>(null)

  // Detail Modal
  const [selectedTransfer, setSelectedTransfer] = useState<InterTransferItem | null>(null)
  const [transferDetail, setTransferDetail] = useState<{
    header: any
    gl_entries: GLEntry[]
  } | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)

  // Print Dialog
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  // Entry Modal
  const [entryModalOpen, setEntryModalOpen] = useState(false)
  const [currentStep, setCurrentStep] = useState(1)
  const [saving, setSaving] = useState(false)

  const [formData, setFormData] = useState({
    transfer_no: 0,
    transfer_date: "29/09/26",
    from_bank: "BBL",
    to_bank: "KTB",
    amount: 0,
    cheque_no: "",
    narrative: "",
  })
  const [formGLEntries, setFormGLEntries] = useState<GLEntry[]>([])

  // ── Fetch Master Data & Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/lookups`)
      if (res.ok) {
        const d = await res.json()
        setBanks((d.banks || []).map((b: any) => ({ code: b.code, name: b.name })))
        setAccounts((d.accounts || []).map((a: any) => ({ code: a.code, name: a.name })))
      }
    } catch (e) {
      console.error(e)
    }
  }, [])

  const fetchTransfers = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm280c/transfers?page_size=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการโอนเงินได้")
      const data = await res.json()
      setTransfers(data.items || [])
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTransfers()
    fetchLookups()
  }, [fetchTransfers, fetchLookups])

  // ── Keyboard Shortcuts ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" && !entryModalOpen) {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (entryModalOpen) {
          setEntryModalOpen(false)
        } else if (detailModalOpen) {
          setDetailModalOpen(false)
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F12" && !entryModalOpen) {
        e.preventDefault()
        fetchTransfers()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchTransfers, entryModalOpen, detailModalOpen])

  // ── Open Add Mode ──
  const handleOpenAdd = () => {
    setCurrentStep(1)
    setFormData({
      transfer_no: 0,
      transfer_date: "29/09/26",
      from_bank: "BBL",
      to_bank: "KTB",
      amount: 0,
      cheque_no: "",
      narrative: "",
    })
    setFormGLEntries([
      {
        seq_no: 1,
        prefix_code: "0000",
        account_code: "0-2-01-00",
        account_name: "เงินฝากธนาคารปลายทาง",
        debit_credit: "D",
        amount: 0,
        narrative: "โอนเงินเข้า",
      },
      {
        seq_no: 2,
        prefix_code: "0000",
        account_code: "0-2-02-00",
        account_name: "เงินฝากธนาคารต้นทาง",
        debit_credit: "C",
        amount: 0,
        narrative: "โอนเงินออก",
      },
    ])
    setEntryModalOpen(true)
  }

  // ── Auto-update GL amounts ──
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
  const openLookup = (type: "bank" | "account", targetField: "from" | "to" | "gl", glIndex: number | null = null) => {
    setTargetGLIndex(glIndex)
    if (type === "bank") {
      setLookupTitle("ค้นหารหัสธนาคาร (F4 Lookups - SFLBNK)")
      setLookupItems(banks)
      setLookupTargetField(targetField)
    } else if (type === "account") {
      setLookupTitle("ค้นหาผังบัญชีแยกประเภท (F4 Lookups - SFLACC)")
      setLookupItems(accounts)
      setLookupTargetField("account")
    }
    setLookupOpen(true)
  }

  const handleSelectLookup = (item: LookupItem) => {
    if (lookupTargetField === "from") {
      setFormData((prev) => ({ ...prev, from_bank: item.code }))
    } else if (lookupTargetField === "to") {
      setFormData((prev) => ({ ...prev, to_bank: item.code }))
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

  // ── View Detail ──
  const handleViewDetail = async (item: InterTransferItem) => {
    setSelectedTransfer(item)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm280c/transfers/${item.transfer_no}`)
      if (res.ok) {
        const d = await res.json()
        setTransferDetail(d)
        setDetailModalOpen(true)
      } else {
        alert("ไม่พบรายละเอียดใบโอนเงิน")
      }
    } catch (e) {
      alert("เกิดข้อผิดพลาดในการโหลดรายละเอียด")
    }
  }

  // ── Open Print ──
  const handleOpenPrint = (header: any, gl_entries: GLEntry[]) => {
    const net = header.amount || header.total_amount || 0
    const printObj: VoucherPrintData = {
      voucher_title: "ใบสำคัญการโอนเงิน (Bank Transfer Voucher)",
      doc_no: header.transfer_no || header.doc_no || header.payment_no,
      doc_date: header.transfer_date || header.transfer_date_formatted || "29/09/26",
      ref_doc_no: header.cheque_no ? `เช็ค #${header.cheque_no}` : "",
      payment_method: `โอนระหว่างธนาคาร (${header.from_bank} -> ${header.to_bank})`,
      payee_name: `ธนาคาร ${header.to_bank} (รับโอน)`,
      gl_entries: gl_entries.map((g) => ({
        seq_no: g.seq_no,
        account_code: g.account_code,
        account_name: g.account_name,
        debit_credit: g.debit_credit,
        amount: g.amount,
        narrative: g.narrative,
      })),
      total_gross: net,
      net_amount: net,
      narrative: header.narrative,
    }
    setPrintData(printObj)
    setPrintOpen(true)
  }

  // ── Save Transfer ──
  const handleSaveTransfer = async () => {
    const totDr = formGLEntries
      .filter((g) => g.debit_credit === "D")
      .reduce((s, g) => s + (g.amount || 0), 0)
    const totCr = formGLEntries
      .filter((g) => g.debit_credit === "C")
      .reduce((s, g) => s + (g.amount || 0), 0)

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
      setEntryModalOpen(false)
      fetchTransfers()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  // ── Filtered & Paginated ──
  const filteredTransfers = useMemo(() => {
    let result = [...transfers]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (t) =>
          t.transfer_no.toString().includes(q) ||
          t.from_bank?.toLowerCase().includes(q) ||
          t.to_bank?.toLowerCase().includes(q) ||
          t.narrative?.toLowerCase().includes(q)
      )
    }
    return result.sort((a, b) => as400SortCompare(String(b.transfer_no), String(a.transfer_no)))
  }, [transfers, searchQuery])

  const totalPages = Math.ceil(filteredTransfers.length / PAGE_SIZE) || 1
  const paginatedTransfers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredTransfers.slice(start, start + PAGE_SIZE)
  }, [filteredTransfers, page])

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

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-20">
      <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-3 flex flex-col">
      {/* ── Top Header Bar (Rule 10: No top-left back button) ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 px-2 py-0.5 rounded text-xs">
                APM280C
              </span>
              <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
                จัดทำการโอนเงินระหว่างสมุด (Online Process Payment Transfer Between Books)
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-8 px-3 flex items-center gap-1.5 shadow"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>จัดทำรายการโอนเงิน (F1)</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchTransfers}
            disabled={loading}
            className="h-8 px-2.5 text-xs bg-white dark:bg-slate-900 border-slate-300"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            <span>รีเฟรช (F12)</span>
          </Button>
        </div>
      </div>

      {/* ── Search Toolbar (SCRN00 Parameters) ── */}
      <div className="bg-white dark:bg-slate-900 rounded border border-slate-300 dark:border-slate-800 p-3 shadow-sm flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 flex-1 min-w-[280px] max-w-md">
          <div className="relative w-full">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              type="text"
              placeholder="ค้นหาเลขที่การโอน, ธนาคารต้นทาง, ธนาคารปลายทาง..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="pl-9 h-8 text-xs bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 focus-visible:ring-blue-500"
            />
          </div>
        </div>
        <div className="text-xs text-slate-500">
          พบทั้งหมด: <strong className="text-blue-600">{filteredTransfers.length} รายการ</strong>
        </div>
      </div>

      {/* ── Transfers Master Table Card (Rule 12: Viewport Bounded & Inner Scroll) ── */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[260px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
          <Table className="text-xs w-full border-collapse">
            <TableHeader className="bg-slate-100/90 dark:bg-slate-800/90 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10 shadow-sm text-xs">
              <TableRow>
                <TableHead className="w-14 text-center font-bold whitespace-nowrap">สถานะ</TableHead>
                <TableHead className="w-28 font-bold whitespace-nowrap">เลขที่ใบโอน</TableHead>
                <TableHead className="w-24 text-center font-bold whitespace-nowrap">วันที่</TableHead>
                <TableHead className="w-32 font-bold whitespace-nowrap">ธนาคารต้นทาง</TableHead>
                <TableHead className="w-32 font-bold whitespace-nowrap">ธนาคารปลายทาง</TableHead>
                <TableHead className="w-28 font-bold whitespace-nowrap">เช็คเลขที่</TableHead>
                <TableHead className="font-bold whitespace-nowrap">คำอธิบายรายการ</TableHead>
                <TableHead className="w-32 text-right font-bold whitespace-nowrap">จำนวนเงิน</TableHead>
                <TableHead className="w-20 text-center font-bold whitespace-nowrap">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-blue-500" />
                    <span>กำลังโหลดข้อมูลการโอนเงิน...</span>
                  </TableCell>
                </TableRow>
              ) : paginatedTransfers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-slate-400">
                    ไม่พบรายการโอนเงินระหว่างสมุด
                  </TableCell>
                </TableRow>
              ) : (
                paginatedTransfers.map((t) => (
                  <TableRow key={t.transfer_no} className="hover:bg-slate-50 text-xs">
                    <TableCell className="text-center whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-1.5 py-0 h-4 font-normal",
                          t.status === "I"
                            ? "bg-red-50 text-red-600 border-red-200"
                            : "bg-blue-50 text-blue-700 border-blue-200"
                        )}
                      >
                        {t.status === "I" ? "ยกเลิก" : "ปกติ"}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                      {t.transfer_no}
                    </TableCell>
                    <TableCell className="text-center text-slate-600 whitespace-nowrap">
                      {t.transfer_date || t.transfer_date_formatted}
                    </TableCell>
                    <TableCell className="font-medium text-slate-800 whitespace-nowrap">
                      {t.from_bank}
                    </TableCell>
                    <TableCell className="font-medium text-slate-800 whitespace-nowrap">
                      {t.to_bank}
                    </TableCell>
                    <TableCell className="font-mono text-slate-500 whitespace-nowrap">
                      {t.cheque_no || "-"}
                    </TableCell>
                    <TableCell className="text-slate-600 truncate max-w-xs">
                      {t.narrative || "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                      {formatCurrency(t.amount)}
                    </TableCell>
                    <TableCell className="text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleViewDetail(t)}
                          className="h-7 w-7 p-0 text-slate-600 hover:text-blue-600"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleViewDetail(t)}
                          className="h-7 w-7 p-0 text-slate-600 hover:text-blue-600"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* ── Pagination Controls inside Card (Rule 7) ── */}
        <div className="p-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 mt-auto z-10">
          <div>
            แสดง {paginatedTransfers.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredTransfers.length)} จากทั้งหมด{" "}
            {filteredTransfers.length.toLocaleString()} รายการ (หน้าละ {PAGE_SIZE} แถว)
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" /> ก่อนหน้า
            </Button>
            <span className="px-2 font-medium text-slate-700 dark:text-slate-300">
              หน้า {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </div>
    </div>

    {/* Fixed Bottom Footer Bar (APM130 Standard) */}
    <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
        <span>
          แสดง <strong>{filteredTransfers.length}</strong> รายการ จาก AS/400
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          onClick={handleOpenAdd}
          className="h-8 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1.5 shadow-sm"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>+ จัดทำใบโอนเงิน (F1)</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={fetchTransfers}
          disabled={loading}
          className="h-8 text-xs gap-1 text-slate-600 border-slate-300"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          <span>รีเฟรช (F12)</span>
        </Button>
      </div>

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.push("/disbursement")}
          className="h-8 text-xs text-slate-600 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
        >
          ออก (F3)
        </Button>
      </div>
    </footer>

      {/* ── 3-STEP WIZARD (SCRN01 Header -> SCRN02 GL Distribution -> SCRN03 Summary) ── */}
      <Dialog open={entryModalOpen} onOpenChange={setEntryModalOpen}>
        <DialogContent showClose={false} className="max-w-3xl max-h-[88vh] flex flex-col p-0 overflow-hidden bg-white shadow-2xl">
          <DialogHeader className="px-6 py-3.5 bg-slate-100 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-base font-bold text-slate-800">
                  จัดทำใบสำคัญโอนเงินระหว่างสมุด (Bank Transfer Voucher)
                </DialogTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  ขั้นตอนที่ {currentStep} จาก 3:{" "}
                  {currentStep === 1 && "หัวเอกสารและธนาคารต้นทาง/ปลายทาง (SCRN01)"}
                  {currentStep === 2 && "การลงบัญชี GL เดบิตธนาคารปลายทาง / เครดิตต้นทาง (SCRN02)"}
                  {currentStep === 3 && "สรุปยอดเงินและยืนยัน (SCRN03)"}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {[
                  { step: 1, title: "ขั้นตอนที่ 1: หัวเอกสารและธนาคารต้นทาง/ปลายทาง (SCRN01)" },
                  { step: 2, title: "ขั้นตอนที่ 2: การลงบัญชี GL เดบิตธนาคารปลายทาง / เครดิตต้นทาง (SCRN02)" },
                  { step: 3, title: "ขั้นตอนที่ 3: สรุปยอดเงินและยืนยัน (SCRN03)" },
                ].map(({ step, title }) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setCurrentStep(step)}
                    title={title}
                    className={cn(
                      "w-7 h-7 rounded-full text-xs font-bold transition-all flex items-center justify-center cursor-pointer hover:scale-105",
                      currentStep === step
                        ? "bg-blue-600 text-white shadow ring-2 ring-blue-300 dark:ring-blue-700"
                        : currentStep > step
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200"
                        : "bg-slate-200 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-300"
                    )}
                  >
                    {step}
                  </button>
                ))}
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {currentStep === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่ใบโอน</label>
                    <Input disabled value="สร้างอัตโนมัติ (Auto)" className="h-8 text-xs bg-slate-100 font-mono text-slate-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">วันที่โอนเงิน</label>
                    <AS400DatePicker
                      value={formData.transfer_date}
                      onChange={(val) => setFormData((prev) => ({ ...prev, transfer_date: val }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">เช็คเลขที่ (ถ้ามี)</label>
                    <Input
                      value={formData.cheque_no}
                      onChange={(e) => setFormData((prev) => ({ ...prev, cheque_no: e.target.value }))}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 p-3.5 bg-blue-50/60 rounded border border-blue-200">
                  <div>
                    <label className="block text-xs font-bold text-blue-900 mb-1">จากธนาคารต้นทาง (From Bank)</label>
                    <div className="flex gap-1.5">
                      <Input
                        value={formData.from_bank}
                        onChange={(e) => setFormData((prev) => ({ ...prev, from_bank: e.target.value }))}
                        className="h-8 text-xs font-mono uppercase bg-white"
                      />
                      <Button size="sm" variant="outline" type="button" onClick={() => openLookup("bank", "from")} className="h-8 px-2 text-xs">
                        F4
                      </Button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-blue-900 mb-1">เข้าธนาคารปลายทาง (To Bank)</label>
                    <div className="flex gap-1.5">
                      <Input
                        value={formData.to_bank}
                        onChange={(e) => setFormData((prev) => ({ ...prev, to_bank: e.target.value }))}
                        className="h-8 text-xs font-mono uppercase bg-white"
                      />
                      <Button size="sm" variant="outline" type="button" onClick={() => openLookup("bank", "to")} className="h-8 px-2 text-xs">
                        F4
                      </Button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">จำนวนเงินที่โอน</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.amount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => handleAmountChange(parseFloat(e.target.value) || 0)}
                    className="h-9 text-sm text-right font-mono font-bold text-blue-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">คำอธิบายรายการ</label>
                  <Input
                    value={formData.narrative}
                    onChange={(e) => setFormData((prev) => ({ ...prev, narrative: e.target.value }))}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}

            {currentStep === 2 && (
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-700">การบันทึกบัญชี GL</span>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() =>
                      setFormGLEntries((prev) => [
                        ...prev,
                        {
                          seq_no: prev.length + 1,
                          prefix_code: "0000",
                          account_code: "0-2-01-00",
                          account_name: "เงินฝากธนาคาร",
                          debit_credit: "D",
                          amount: 0,
                          narrative: formData.narrative,
                        },
                      ])
                    }
                    className="h-7 text-xs"
                  >
                    <Plus className="h-3 w-3 mr-1" /> เพิ่มแถว GL
                  </Button>
                </div>

                <div className="border border-slate-200 rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-100 text-xs">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead className="w-16">Prefix</TableHead>
                        <TableHead className="w-32">รหัสบัญชี</TableHead>
                        <TableHead>ชื่อบัญชี</TableHead>
                        <TableHead className="w-16 text-center">Dr/Cr</TableHead>
                        <TableHead className="w-32 text-right">จำนวนเงิน</TableHead>
                        <TableHead className="w-10 text-center">ลบ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {formGLEntries.map((gl, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="text-center font-mono text-slate-400">{idx + 1}</TableCell>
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
                              maxLength={4}
                              className="h-7 text-xs font-mono"
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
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
                                className="h-7 text-xs font-mono font-bold"
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                type="button"
                                onClick={() => openLookup("account", "gl", idx)}
                                className="h-7 px-1 text-[10px]"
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
                              className="h-7 text-xs"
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
                              className={cn(
                                "h-7 text-xs font-bold rounded px-1 border",
                                gl.debit_credit === "D"
                                  ? "bg-blue-50 text-blue-700 border-blue-300"
                                  : "bg-amber-50 text-amber-700 border-amber-300"
                              )}
                            >
                              <option value="D">Dr</option>
                              <option value="C">Cr</option>
                            </select>
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              step="0.01"
                              value={gl.amount}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].amount = val
                                  return next
                                })
                              }}
                              className="h-7 text-xs text-right font-mono font-bold"
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setFormGLEntries((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div
                  className={cn(
                    "p-3 rounded border flex items-center justify-between text-xs",
                    isGLBalanced ? "bg-emerald-50 text-emerald-900 border-emerald-300" : "bg-red-50 text-red-900 border-red-300"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {isGLBalanced ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertCircle className="h-4 w-4 text-red-600" />}
                    <span className="font-bold">
                      {isGLBalanced
                        ? "ผลรวมเดบิต = เครดิต สมดุลเรียบร้อย"
                        : `เดบิตและเครดิตไม่สมดุล (ต่างกัน ${formatCurrency(Math.abs(totalDr - totalCr))} บาท)`}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs">
                    <span>Dr: <strong>{formatCurrency(totalDr)}</strong></span>
                    <span>Cr: <strong>{formatCurrency(totalCr)}</strong></span>
                  </div>
                </div>
              </div>
            )}

            {currentStep === 3 && (
              <div className="space-y-4">
                <div className="p-4 bg-slate-50 rounded border border-slate-200 space-y-3">
                  <h3 className="font-bold text-sm text-slate-800 border-b pb-2">
                    สรุปการจัดทำใบสำคัญโอนเงิน
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500">โอนจากธนาคาร: </span>
                      <strong className="text-blue-900 font-bold">{formData.from_bank}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">เข้าธนาคาร: </span>
                      <strong className="text-blue-900 font-bold">{formData.to_bank}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">วันที่โอน: </span>
                      <strong>{formData.transfer_date}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">เช็คเลขที่: </span>
                      <span>{formData.cheque_no || "-"}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded border border-slate-200 flex justify-between items-center">
                    <div>
                      <span className="text-xs text-slate-500">จำนวนเงินตัวอักษร:</span>
                      <div className="font-bold text-slate-900 text-sm">
                        ( {thaiBahtText(formData.amount)} )
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-slate-500">ยอดเงินโอน:</span>
                      <div className="font-mono font-bold text-lg text-blue-700">
                        {formatCurrency(formData.amount)} บาท
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-6 py-3 bg-slate-100 border-t border-slate-200 flex justify-between items-center sm:justify-between">
            <div>
              {currentStep > 1 && (
                <Button size="sm" variant="outline" onClick={() => setCurrentStep((s) => s - 1)} className="h-8 text-xs">
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" /> ย้อนกลับ
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setEntryModalOpen(false)} className="h-8 text-xs">
                ยกเลิก (Esc)
              </Button>
              {currentStep < 3 ? (
                <Button size="sm" onClick={() => setCurrentStep((s) => s + 1)} className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white">
                  ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              ) : (
                <Button size="sm" disabled={saving || !isGLBalanced} onClick={handleSaveTransfer} className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold shadow">
                  {saving ? "กำลังบันทึก..." : "ยืนยันและบันทึกการโอนเงิน (F9)"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DETAIL MODAL ── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent showClose={false} className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white shadow-2xl">
          <DialogHeader className="px-6 py-3.5 bg-slate-100 border-b border-slate-200 flex justify-between items-center">
            <DialogTitle className="text-base font-bold text-slate-800">
              รายละเอียดใบสำคัญโอนเงิน #{transferDetail?.header?.transfer_no || transferDetail?.header?.payment_no}
            </DialogTitle>
          </DialogHeader>

          <div className="p-6 space-y-4 text-xs overflow-y-auto">
            {transferDetail && (
              <>
                <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded border border-slate-200">
                  <div>
                    <span className="text-slate-500">โอนจากธนาคาร: </span>
                    <strong>{transferDetail.header.from_bank || transferDetail.header.bank_code}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">เข้าธนาคาร: </span>
                    <strong>{transferDetail.header.to_bank || transferDetail.header.vendor_code}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่โอน: </span>
                    <strong className="font-mono">{transferDetail.header.transfer_date || transferDetail.header.payment_date}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ยอดเงินโอน: </span>
                    <strong className="font-mono font-bold text-blue-700 text-sm">
                      {formatCurrency(transferDetail.header.amount || transferDetail.header.total_amount)} บาท
                    </strong>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-slate-700 mb-1.5">การบันทึกบัญชี GL:</h4>
                  <table className="w-full text-xs border border-slate-200">
                    <thead className="bg-slate-100 font-bold">
                      <tr>
                        <th className="p-1.5 text-left">รหัสบัญชี</th>
                        <th className="p-1.5 text-left">ชื่อบัญชี</th>
                        <th className="p-1.5 text-right w-24">เดบิต (Dr)</th>
                        <th className="p-1.5 text-right w-24">เครดิต (Cr)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transferDetail.gl_entries.map((gl, i) => (
                        <tr key={i} className="border-b">
                          <td className="p-1.5 font-mono font-bold">{gl.account_code}</td>
                          <td className="p-1.5">{gl.account_name}</td>
                          <td className="p-1.5 text-right font-mono">{gl.debit_credit === "D" ? formatCurrency(gl.amount) : ""}</td>
                          <td className="p-1.5 text-right font-mono">{gl.debit_credit === "C" ? formatCurrency(gl.amount) : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <DialogFooter className="px-6 py-2.5 bg-slate-100 border-t border-slate-200 flex justify-between">
            <Button
              size="sm"
              onClick={() => {
                if (transferDetail) {
                  handleOpenPrint(transferDetail.header, transferDetail.gl_entries)
                }
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-7 px-3 flex items-center gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" /> พิมพ์ใบสำคัญโอนเงิน (F8)
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDetailModalOpen(false)} className="h-7 text-xs">
              ปิด (Esc)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lookups & Print */}
      <SearchLookupDialog open={lookupOpen} onOpenChange={setLookupOpen} title={lookupTitle} items={lookupItems} onSelect={handleSelectLookup} />
      <VoucherPrintDialog open={printOpen} onOpenChange={setPrintOpen} data={printData} />
    </div>
  )
}
