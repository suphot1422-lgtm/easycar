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
  Search,
  RefreshCw,
  Plus,
  Trash2,
  ArrowLeft,
  ReceiptText,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Eye,
  Building2,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { GLJournalVoucherModal } from "../components/GLVoucherModals"

const PAGE_SIZE = 10

export default function GLM210Page() {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [docCodeFilter, setDocCodeFilter] = useState("")
  const [companyCode, setCompanyCode] = useState("99")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Voucher preview modal state
  const [selectedVoucher, setSelectedVoucher] = useState<{ doc_code: string; doc_no: number } | null>(null)

  // Voucher Form State (Strictly empty, no dummy data per AGENTS.md Rule 5)
  const [voucherForm, setVoucherForm] = useState({
    company_code: "99",
    branch_code: "00",
    doc_code: "JV",
    doc_no: 0,
    doc_date: 260101,
    batch_no: 1,
    narration: "",
    lines: [
      { account_code: "", narration: "", debit_credit: "D", amount: 0, prefix_code: "0000" },
      { account_code: "", narration: "", debit_credit: "C", amount: 0, prefix_code: "0000" },
    ],
  })

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      let url = `/api/v1/gl/daily-transactions?limit=500&company_code=${companyCode}`
      if (docCodeFilter) url += `&doc_code=${docCodeFilter}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setData(json.items || [])
      if (json.items?.length > 0) setSelectedRow(0)
    } catch (err) {
      console.error("Error loading GLM210:", err)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [docCodeFilter, companyCode])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(
        (r) =>
          (r.doc_no && String(r.doc_no).toLowerCase().includes(q)) ||
          (r.narration && r.narration.toLowerCase().includes(q)) ||
          (r.account_code && r.account_code.toLowerCase().includes(q)) ||
          (r.prefix_code && r.prefix_code.toLowerCase().includes(q))
      )
    }
    result.sort((a, b) => as400SortCompare(String(a.doc_no || ""), String(b.doc_no || "")))
    return result
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const totals = useMemo(() => {
    let totDr = 0
    let totCr = 0
    filteredData.forEach((r) => {
      const amt = Number(r.amount) || 0
      if (r.debit_credit === "D") totDr += amt
      else totCr += amt
    })
    return { totDr, totCr }
  }, [filteredData])

  // Modal Line calculations
  const modalDrTotal = useMemo(() => {
    return voucherForm.lines
      .filter((l) => l.debit_credit === "D")
      .reduce((sum, l) => sum + (Number(l.amount) || 0), 0)
  }, [voucherForm.lines])

  const modalCrTotal = useMemo(() => {
    return voucherForm.lines
      .filter((l) => l.debit_credit === "C")
      .reduce((sum, l) => sum + (Number(l.amount) || 0), 0)
  }, [voucherForm.lines])

  const isModalBalanced = Math.abs(modalDrTotal - modalCrTotal) < 0.01

  const addVoucherLine = () => {
    setVoucherForm({
      ...voucherForm,
      lines: [
        ...voucherForm.lines,
        { account_code: "", narration: "", debit_credit: "D", amount: 0, prefix_code: "0000" },
      ],
    })
  }

  const removeVoucherLine = (index: number) => {
    if (voucherForm.lines.length <= 1) return
    const nextLines = [...voucherForm.lines]
    nextLines.splice(index, 1)
    setVoucherForm({ ...voucherForm, lines: nextLines })
  }

  const updateVoucherLine = (index: number, field: string, val: any) => {
    const nextLines = [...voucherForm.lines]
    nextLines[index] = { ...nextLines[index], [field]: val }
    setVoucherForm({ ...voucherForm, lines: nextLines })
  }

  const handleRowDoubleClick = (row: any) => {
    if (row && row.doc_no) {
      setSelectedVoucher({
        doc_code: row.doc_code || "JV",
        doc_no: Number(row.doc_no),
      })
    }
  }

  const handleViewCurrent = () => {
    if (selectedRow !== null && paginatedData[selectedRow % PAGE_SIZE]) {
      handleRowDoubleClick(paginatedData[selectedRow % PAGE_SIZE])
    } else if (paginatedData.length > 0) {
      handleRowDoubleClick(paginatedData[0])
    }
  }

  const handleSaveVoucher = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isModalBalanced) {
      alert("ยอดเดบิตและเครดิตไม่สมดุลกัน กรุณาตรวจสอบ")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/gl/daily-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(voucherForm),
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || "Failed to save voucher")
      }
      alert("บันทึกใบสำคัญรายวันเรียบร้อยแล้ว")
      setShowAddModal(false)
      fetchData()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6" || e.key === "F1") {
        e.preventDefault()
        setShowAddModal(true)
      } else if (e.key === "Enter" && !showAddModal && !selectedVoucher) {
        if (selectedRow !== null) {
          e.preventDefault()
          handleViewCurrent()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, showAddModal, selectedVoucher, selectedRow, paginatedData])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {/* Top Banner */}
      <div className="flex items-center justify-between bg-card border-b border-border px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded">
            <ReceiptText className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground tracking-tight">
                GLM210 — บันทึกรายการสมุดรายวันทั่วไปประจำวัน (Process Daily G/L Transaction)
              </span>
              <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                ISZLIB/GLSRC (GLM210S / GSKGT1)
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
              </span>
              <span>•</span>
              <span>บันทึกรายการรายวันตาม Batch No, ใบสำคัญ (JV/RV/PV), ตรวจสอบดุลเดบิต-เครดิต (ดับเบิลคลิกแถวเพื่อดูใบสำคัญและพิมพ์)</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Company Selector */}
          <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border">
            <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setPage(1)
              }}
              className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
            >
              <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
              <option value="88">88 — บจก. สงวนไทยสเตนเลส</option>
              <option value="77">77 — บจก. อีซูซุระยอง</option>
              <option value="11">11 — บจก. เอ.ที.พร็อพเพอตี้</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border">
            <span className="text-[11px] text-muted-foreground">ประเภทเอกสาร:</span>
            <select
              value={docCodeFilter}
              onChange={(e) => {
                setDocCodeFilter(e.target.value)
                setPage(1)
              }}
              className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
            >
              <option value="">ทั้งหมด (All)</option>
              <option value="JV">JV - รายวันทั่วไป</option>
              <option value="RV">RV - ใบสำคัญรับ</option>
              <option value="PV">PV - ใบสำคัญจ่าย</option>
              <option value="A00">A00 - รายการปรับปรุง</option>
            </select>
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="ค้นหาเลขที่ / บัญชี / คำอธิบาย..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="pl-8 h-7 text-xs w-56"
            />
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
            <TableRow className="h-7 hover:bg-transparent">
              <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
              <TableHead className="w-16 text-center text-[11px] font-semibold">ประเภท</TableHead>
              <TableHead className="w-28 text-center text-[11px] font-semibold font-mono">เลขที่ใบสำคัญ</TableHead>
              <TableHead className="w-24 text-center text-[11px] font-semibold">วันที่เอกสาร</TableHead>
              <TableHead className="w-16 text-center text-[11px] font-semibold">Batch</TableHead>
              <TableHead className="w-16 text-center text-[11px] font-semibold">Prefix</TableHead>
              <TableHead className="w-32 text-[11px] font-semibold font-mono">รหัสบัญชี</TableHead>
              <TableHead className="text-[11px] font-semibold">คำอธิบายรายการ (Narration)</TableHead>
              <TableHead className="w-16 text-center text-[11px] font-semibold">Dr/Cr</TableHead>
              <TableHead className="w-32 text-right text-[11px] font-semibold font-mono">จำนวนเงิน</TableHead>
              <TableHead className="w-20 text-center text-[11px] font-semibold">ผู้บันทึก</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="h-64 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                    <span>กำลังโหลดรายการรายวัน GSKGT1...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="h-64 text-center text-xs text-muted-foreground">
                  ไม่พบรายการรายวัน (บริษัท {companyCode})
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((row, rIdx) => {
                const globalIdx = (page - 1) * PAGE_SIZE + rIdx
                const isSelected = selectedRow === globalIdx
                return (
                  <TableRow
                    key={rIdx}
                    onClick={() => setSelectedRow(globalIdx)}
                    onDoubleClick={() => handleRowDoubleClick(row)}
                    title="ดับเบิลคลิกเพื่อดูใบสำคัญลงบัญชี (Journal Voucher) และสั่งพิมพ์"
                    className={cn(
                      "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                      isSelected
                        ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium"
                        : "hover:bg-muted/40",
                      rIdx % 2 === 1 && !isSelected && "bg-muted/15"
                    )}
                  >
                    <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                      {globalIdx + 1}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {row.doc_code}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                      {row.doc_no}
                    </TableCell>
                    <TableCell className="text-center font-mono">{row.doc_date_formatted || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{row.batch_no || "0"}</TableCell>
                    <TableCell className="text-center font-mono">{row.prefix_code || "0000"}</TableCell>
                    <TableCell className="font-mono font-semibold text-emerald-600">
                      {row.account_code}
                    </TableCell>
                    <TableCell className="truncate max-w-xs">{row.narration || "-"}</TableCell>
                    <TableCell className="text-center">
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-mono font-bold text-[10px]",
                          row.debit_credit === "D"
                            ? "text-emerald-600 bg-emerald-500/10 border-emerald-500/30"
                            : "text-indigo-600 bg-indigo-500/10 border-indigo-500/30"
                        )}
                      >
                        {row.debit_credit}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-foreground">
                      {formatCurrency(row.amount)}
                    </TableCell>
                    <TableCell className="text-center text-[10px] text-muted-foreground">{row.user_id || "-"}</TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Pinned Action Bar & Pagination (PAGE_SIZE = 10 Standard) */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination & Totals Row */}
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
          <div className="flex items-center gap-4">
            <span className="text-muted-foreground">
              ทั้งหมด: <strong className="text-foreground font-mono">{filteredData.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
            </span>
            <span className="text-muted-foreground">
              รวมเดบิต (Dr): <strong className="text-emerald-600 font-mono font-bold">฿{formatCurrency(totals.totDr)}</strong>
            </span>
            <span className="text-muted-foreground">
              รวมเครดิต (Cr): <strong className="text-indigo-600 font-mono font-bold">฿{formatCurrency(totals.totCr)}</strong>
            </span>
            {Math.abs(totals.totDr - totals.totCr) < 0.01 ? (
              <Badge variant="outline" className="text-emerald-600 bg-emerald-500/10 border-emerald-500/30 text-[10px]">
                <CheckCircle2 className="mr-1 h-3 w-3" /> Balanced
              </Badge>
            ) : (
              <Badge variant="destructive" className="text-[10px]">
                <AlertCircle className="mr-1 h-3 w-3" /> Diff: ฿{formatCurrency(Math.abs(totals.totDr - totals.totCr))}
              </Badge>
            )}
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

        {/* Function Keys Row */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Button
            size="sm"
            onClick={() => setShowAddModal(true)}
            className="h-7 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> บันทึกใบสำคัญ (F1)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleViewCurrent}
            disabled={paginatedData.length === 0}
            className="h-7 text-[11px] px-2.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 border-blue-200"
          >
            <Eye className="mr-1 h-3.5 w-3.5" /> ดูใบสำคัญ / สั่งพิมพ์ (Enter)
          </Button>

          <Button variant="outline" size="sm" onClick={fetchData} className="h-7 text-[11px] px-2.5">
            <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F5)
          </Button>

          <div className="flex-1" />

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => router.push("/gl")}
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
          </Button>
        </div>
      </div>

      {/* Add Voucher Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-card border border-border rounded-lg shadow-2xl max-w-3xl w-full p-4 space-y-3 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-border pb-2 shrink-0">
              <div>
                <span className="font-bold text-sm">บันทึกใบสำคัญสมุดรายวันทั่วไป (GLM210)</span>
                <p className="text-[11px] text-muted-foreground">
                  บริษัท: <span className="font-semibold text-emerald-700">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</span>
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setShowAddModal(false)} className="h-6 w-6 p-0">
                ✕
              </Button>
            </div>

            <form onSubmit={handleSaveVoucher} className="space-y-3 flex-1 overflow-auto text-xs">
              {/* Header Fields */}
              <div className="grid grid-cols-4 gap-2 bg-muted/30 p-2.5 rounded border border-border">
                <div>
                  <label className="text-muted-foreground block mb-0.5">ประเภทเอกสาร</label>
                  <select
                    value={voucherForm.doc_code}
                    onChange={(e) => setVoucherForm({ ...voucherForm, doc_code: e.target.value })}
                    className="w-full h-7 border border-border rounded px-2 bg-background font-mono text-xs"
                  >
                    <option value="JV">JV - รายวันทั่วไป</option>
                    <option value="RV">RV - ใบสำคัญรับ</option>
                    <option value="PV">PV - ใบสำคัญจ่าย</option>
                    <option value="A00">A00 - รายการปรับปรุง</option>
                  </select>
                </div>
                <div>
                  <label className="text-muted-foreground block mb-0.5">เลขที่ใบสำคัญ</label>
                  <Input
                    type="number"
                    value={voucherForm.doc_no === 0 ? "" : voucherForm.doc_no}
                    onChange={(e) => setVoucherForm({ ...voucherForm, doc_no: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="h-7 text-xs font-mono font-bold"
                    placeholder="0"
                    required
                  />
                </div>
                <div>
                  <label className="text-muted-foreground block mb-0.5">วันที่เอกสาร (YYMMDD)</label>
                  <Input
                    type="number"
                    value={voucherForm.doc_date}
                    onChange={(e) => setVoucherForm({ ...voucherForm, doc_date: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="h-7 text-xs font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="text-muted-foreground block mb-0.5">Batch No.</label>
                  <Input
                    type="number"
                    value={voucherForm.batch_no}
                    onChange={(e) => setVoucherForm({ ...voucherForm, batch_no: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-muted-foreground block mb-0.5">คำอธิบายรายการรวม</label>
                <Input
                  value={voucherForm.narration}
                  onChange={(e) => setVoucherForm({ ...voucherForm, narration: e.target.value })}
                  maxLength={70}
                  className="h-7 text-xs"
                />
              </div>

              {/* Lines Table */}
              <div className="border border-border rounded overflow-hidden">
                <div className="bg-muted/50 px-3 py-1.5 font-semibold text-xs flex justify-between items-center border-b border-border">
                  <span>รายการบันทึกบัญชี (Debit / Credit Lines)</span>
                  <Button type="button" size="sm" onClick={addVoucherLine} className="h-6 text-[11px] px-2 bg-emerald-600 hover:bg-emerald-700 text-white">
                    <Plus className="mr-1 h-3 w-3" /> เพิ่มบรรทัด
                  </Button>
                </div>

                <div className="p-2 space-y-1.5 max-h-56 overflow-auto">
                  {voucherForm.lines.map((line, idx) => (
                    <div key={idx} className="flex items-center gap-2 bg-card p-1.5 rounded border border-border/70">
                      <span className="w-6 text-center font-mono text-muted-foreground">{idx + 1}</span>
                      <Input
                        value={line.account_code}
                        onChange={(e) => updateVoucherLine(idx, "account_code", e.target.value)}
                        placeholder="รหัสบัญชี"
                        maxLength={10}
                        className="w-36 h-7 text-xs font-mono"
                        required
                      />
                      <Input
                        value={line.narration}
                        onChange={(e) => updateVoucherLine(idx, "narration", e.target.value)}
                        placeholder="คำอธิบายบรรทัด"
                        maxLength={40}
                        className="flex-1 h-7 text-xs"
                      />
                      <select
                        value={line.debit_credit}
                        onChange={(e) => updateVoucherLine(idx, "debit_credit", e.target.value)}
                        className="w-16 h-7 border border-border rounded px-1 font-mono font-bold text-xs bg-background"
                      >
                        <option value="D">Dr.</option>
                        <option value="C">Cr.</option>
                      </select>
                      <Input
                        type="number"
                        step="0.01"
                        value={line.amount}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => updateVoucherLine(idx, "amount", Number(e.target.value))}
                        className="w-32 h-7 text-xs font-mono text-right"
                        required
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeVoucherLine(idx)}
                        className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Summary Balance Bar */}
              <div className="flex items-center justify-between p-2.5 bg-muted/40 rounded border border-border text-xs">
                <div className="flex items-center gap-4">
                  <span>รวมเดบิต: <strong className="text-emerald-600 font-mono font-bold">฿{formatCurrency(modalDrTotal)}</strong></span>
                  <span>รวมเครดิต: <strong className="text-indigo-600 font-mono font-bold">฿{formatCurrency(modalCrTotal)}</strong></span>
                </div>
                {isModalBalanced ? (
                  <Badge variant="outline" className="text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> สมดุลแล้ว (Balanced)
                  </Badge>
                ) : (
                  <Badge variant="destructive">
                    <AlertCircle className="mr-1 h-3.5 w-3.5" /> ต่างกัน ฿{formatCurrency(Math.abs(modalDrTotal - modalCrTotal))}
                  </Badge>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border shrink-0">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAddModal(false)} className="h-7 text-xs">
                  ยกเลิก
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting || !isModalBalanced}
                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {submitting ? "กำลังบันทึก..." : "บันทึกใบสำคัญ (Enter)"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Universal Journal Voucher Preview & Print Modal */}
      <GLJournalVoucherModal
        isOpen={!!selectedVoucher}
        onClose={() => setSelectedVoucher(null)}
        docCode={selectedVoucher?.doc_code}
        docNo={selectedVoucher?.doc_no}
      />
    </div>
  )
}
